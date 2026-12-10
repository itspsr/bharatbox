import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateBucketCommand, CreateMultipartUploadCommand, HeadBucketCommand,
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';

export const partBytes = 8 * 1024 * 1024;
const maxBytes = partBytes * 10000;
const bucket = process.env.S3_BUCKET ?? 'bharatbox';
const s3 = new S3Client({
  region: process.env.AWS_REGION ?? 'us-east-1',
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: process.env.S3_PATH_STYLE === 'true',
  requestHandler: { connectionTimeout: 3000, requestTimeout: 30000 },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

export async function prepareStorage() {
  if (process.env.S3_INIT_BUCKET !== 'true') return;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
      return;
    } catch (error) {
      if (storageStatus(error) === 404) {
        await s3.send(new CreateBucketCommand({ Bucket: bucket }));
        return;
      }
      if (attempt === 19) throw error;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

type Upload = {
  id: string; owner_id: string; parent_id: string | null; name: string; bytes: string;
  multipart_id: string | null; completed_item: string | null;
};

async function transaction<T>(db: Pool, operation: (tx: PoolClient) => Promise<T>) {
  const tx = await db.connect();
  try {
    await tx.query('BEGIN');
    const result = await operation(tx);
    await tx.query('COMMIT');
    return result;
  } catch (error) {
    await tx.query('ROLLBACK');
    throw error;
  } finally {
    tx.release();
  }
}

async function lockedUpload(tx: PoolClient, owner: string, id: string): Promise<Upload> {
  const result = await tx.query('SELECT * FROM upload_sessions WHERE owner_id = $1 AND id = $2 FOR UPDATE', [owner, id]);
  if (!result.rowCount) throw new NotFoundException('Upload unavailable');
  return result.rows[0];
}

function storageStatus(error: unknown) {
  return (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
}

export function startUpload(db: Pool, owner: string, parent: string | null, name: string, bytes: unknown) {
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 0 || bytes > maxBytes) {
    throw new BadRequestException('Invalid file size');
  }
  return transaction(db, async tx => {
    const account = await tx.query('SELECT quota_bytes, used_bytes FROM users WHERE id = $1 FOR UPDATE', [owner]);
    const pending = await tx.query('SELECT COALESCE(sum(bytes), 0) AS bytes FROM upload_sessions WHERE owner_id = $1 AND completed_item IS NULL', [owner]);
    if (BigInt(account.rows[0].used_bytes) + BigInt(pending.rows[0].bytes) + BigInt(bytes) > BigInt(account.rows[0].quota_bytes)) {
      throw new ConflictException('Storage quota exceeded');
    }
    const duplicate = await tx.query(
      `SELECT name FROM drive_items WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid AND lower(name) = lower($3)
       UNION ALL
       SELECT name FROM upload_sessions WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid AND lower(name) = lower($3) AND completed_item IS NULL`,
      [owner, parent, name],
    );
    if (duplicate.rowCount) throw new ConflictException('That name is already in use');
    const id = randomUUID();
    const multipart = bytes ? await s3.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: id, ContentType: 'application/octet-stream' })) : null;
    if (bytes && !multipart?.UploadId) throw new ServiceUnavailableException('Storage could not start the upload');
    await tx.query('INSERT INTO upload_sessions (id, owner_id, parent_id, name, bytes, multipart_id) VALUES ($1,$2,$3,$4,$5,$6)', [id, owner, parent, name, bytes, multipart?.UploadId]);
    return { id, partBytes };
  });
}

export async function uploadStatus(db: Pool, owner: string, id?: string) {
  const result = await db.query(
    `SELECT u.id, u.parent_id, u.name, u.bytes, u.completed_item, ${partBytes} AS "partBytes",
       COALESCE((SELECT json_agg(json_build_object('number', number, 'sha256', sha256) ORDER BY number)
                 FROM upload_parts WHERE upload_id = u.id), '[]'::json) AS parts
       FROM upload_sessions u WHERE u.owner_id = $1 AND
       (($2::uuid IS NULL AND u.completed_item IS NULL) OR u.id = $2) ORDER BY u.name`,
    [owner, id ?? null],
  );
  if (id && !result.rowCount) throw new NotFoundException('Upload unavailable');
  return result.rows;
}

export function putPart(db: Pool, owner: string, id: string, part: number, content: unknown) {
  return transaction(db, async tx => {
    const upload = await lockedUpload(tx, owner, id);
    const bytes = Number(upload.bytes);
    const remaining = bytes - (part - 1) * partBytes;
    if (!upload.multipart_id || upload.completed_item || !Number.isInteger(part) || part < 1 || remaining <= 0 ||
        !Buffer.isBuffer(content) || content.length !== Math.min(remaining, partBytes)) {
      throw new BadRequestException('Invalid upload part');
    }
    const result = await s3.send(new UploadPartCommand({
      Bucket: bucket, Key: id, UploadId: upload.multipart_id, PartNumber: part, Body: content,
    }));
    if (!result.ETag) throw new ServiceUnavailableException('Storage did not acknowledge the part');
    const checksum = createHash('sha256').update(content).digest('hex');
    await tx.query('INSERT INTO upload_parts VALUES ($1,$2,$3,$4) ON CONFLICT (upload_id,number) DO UPDATE SET etag = excluded.etag, sha256 = excluded.sha256', [id, part, result.ETag, checksum]);
  });
}

export function finishUpload(db: Pool, owner: string, id: string) {
  return transaction(db, async tx => {
    await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [owner]);
    const upload = await lockedUpload(tx, owner, id);
    if (upload.completed_item) return { id: upload.completed_item };
    const { rows } = await tx.query('SELECT number, etag FROM upload_parts WHERE upload_id = $1 ORDER BY number', [id]);
    const bytes = Number(upload.bytes);
    if (rows.length !== Math.ceil(bytes / partBytes)) throw new ConflictException('Upload has missing parts');
    const item = await tx.query(
      "INSERT INTO drive_items (owner_id,parent_id,name,kind,object_key,bytes) VALUES ($1,$2,$3,'file',$4,$5) ON CONFLICT DO NOTHING RETURNING id",
      [owner, upload.parent_id, upload.name, id, bytes],
    );
    if (!item.rowCount) throw new ConflictException('That name is already in use');
    const key = { Bucket: bucket, Key: id };
    const head = await s3.send(new HeadObjectCommand(key)).catch(error => {
      if (storageStatus(error) === 404) return null;
      throw error;
    });
    if (!head) {
      if (upload.multipart_id) {
        await s3.send(new CompleteMultipartUploadCommand({
          ...key, UploadId: upload.multipart_id,
          MultipartUpload: { Parts: rows.map(row => ({ PartNumber: row.number, ETag: row.etag })) },
        }));
      } else {
        await s3.send(new PutObjectCommand({ ...key, Body: Buffer.alloc(0) }));
      }
    }
    const verified = head ?? await s3.send(new HeadObjectCommand(key));
    if (verified.ContentLength !== bytes) throw new ConflictException('Stored file size does not match');
    await tx.query('UPDATE users SET used_bytes = used_bytes + $1 WHERE id = $2', [bytes, owner]);
    await tx.query('UPDATE upload_sessions SET completed_item = $1 WHERE id = $2', [item.rows[0].id, id]);
    return { id: item.rows[0].id };
  });
}

export function cancelUpload(db: Pool, owner: string, id: string) {
  return transaction(db, async tx => {
    const upload = await lockedUpload(tx, owner, id);
    if (upload.completed_item) throw new ConflictException('Upload already completed');
    const key = { Bucket: bucket, Key: id };
    if (upload.multipart_id) {
      await s3.send(new AbortMultipartUploadCommand({ ...key, UploadId: upload.multipart_id })).catch(error => {
        if (storageStatus(error) !== 404) throw error;
      });
    }
    await s3.send(new DeleteObjectCommand(key));
    await tx.query('DELETE FROM upload_sessions WHERE id = $1', [id]);
  });
}

export async function download(db: Pool, owner: string, id: string) {
  const item = await db.query("SELECT name, object_key FROM drive_items WHERE owner_id = $1 AND id = $2 AND kind = 'file'", [owner, id]);
  if (!item.rowCount) throw new NotFoundException('File unavailable');
  const { name, object_key } = item.rows[0];
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: object_key }));
  if (!result.Body) throw new ServiceUnavailableException('File data unavailable');
  return { name, body: result.Body, length: result.ContentLength };
}
