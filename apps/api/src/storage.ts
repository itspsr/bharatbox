import {recordVaultRequest} from './vault-audit';
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateBucketCommand, CreateMultipartUploadCommand, HeadBucketCommand,
  DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListMultipartUploadsCommand, PutObjectCommand, S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { checkAvailableName, ensureFolder, liveItem, guardRevision, fields } from './drive';
import { Readable } from 'node:stream';
import { streamDavParts } from './dav-parts';
import { accountTransaction } from './auth';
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
  multipart_id: string | null; completed_item: string | null; backup_duplicate: boolean; target_item_id: string | null; expires_at: Date;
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

async function lockedUpload(tx: PoolClient, owner: string, id: string, internal=false): Promise<Upload> {
  const result = await tx.query('SELECT * FROM upload_sessions WHERE owner_id = $1 AND id = $2 AND internal_copy=$3 FOR UPDATE', [owner, id,internal]);
  if (!result.rowCount) throw new NotFoundException('Upload unavailable');
  return result.rows[0];
}

function storageStatus(error: unknown) {
  return (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
}

export function startUpload(db: Pool, owner: string, parent: string | null, name: string, bytes: unknown, fileId: string | null = null,internal=false) {
  if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes < 0 || bytes > maxBytes) {
    throw new BadRequestException('Invalid file size');
  }
  return accountTransaction(db, owner, async tx => {
    const account = await tx.query('SELECT quota_bytes, used_bytes FROM users WHERE id = $1', [owner]);
    const pending = await tx.query('SELECT COALESCE(sum(bytes), 0) AS bytes FROM upload_sessions WHERE owner_id = $1 AND completed_item IS NULL', [owner]);
    if (BigInt(account.rows[0].used_bytes) + BigInt(pending.rows[0].bytes) + BigInt(bytes) > BigInt(account.rows[0].quota_bytes)) {
      throw new ConflictException('Storage quota exceeded');
    }

    if (fileId) {
      const existing = await liveItem(tx, owner, fileId);
      if (existing?.kind !== 'file') throw new NotFoundException('File unavailable');
      parent = existing.parent_id;
    } else {
      await ensureFolder(tx, owner, parent);
      await checkAvailableName(tx, owner, parent, name);
    }

    const id = randomUUID();
    await tx.query(
      'INSERT INTO upload_sessions (id, owner_id, parent_id, name, bytes, target_item_id,internal_copy) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [id, owner, parent, name, bytes, fileId,internal],
    );
    return { id, partBytes };
  });
}

export async function uploadStatus(db: Pool, owner: string, id?: string) {
  const result = await db.query(
    `SELECT u.id, CASE WHEN u.target_item_id IS NOT NULL THEN target.parent_id ELSE u.parent_id END AS parent_id,
       u.name, u.bytes, u.completed_item, u.target_item_id AS "fileId", u.expires_at, ${partBytes} AS "partBytes",
       COALESCE((SELECT json_agg(json_build_object('number', number, 'sha256', sha256) ORDER BY number)
                 FROM upload_parts WHERE upload_id = u.id), '[]'::json) AS parts
       FROM upload_sessions u LEFT JOIN drive_items target ON target.id = u.target_item_id AND target.owner_id = u.owner_id
       WHERE u.owner_id = $1 AND NOT u.internal_copy AND
       (($2::uuid IS NULL AND u.completed_item IS NULL) OR u.id = $2) ORDER BY u.name`,
    [owner, id ?? null],
  );
  if (id && !result.rowCount) throw new NotFoundException('Upload unavailable');
  return result.rows;
}

export async function authorizeChunk(db: Pool, owner: string, id: string) {
  const result = await db.query<Upload>('SELECT completed_item, expires_at FROM upload_sessions WHERE owner_id = $1 AND id = $2 AND NOT internal_copy', [owner, id]);
  if (!result.rowCount) throw new NotFoundException('Upload unavailable');
  const upload = result.rows[0];
  if (upload.completed_item) throw new ConflictException('Upload already completed');
  ensureUploadActive(upload);
}

function ensureUploadActive(upload: Upload) {
  if (upload.expires_at.getTime() <= Date.now()) throw new ConflictException('Upload expired');
}

function validatePart(upload: Upload, part: number, content: unknown): asserts content is Buffer {
  const remaining = Number(upload.bytes) - (part - 1) * partBytes;
  ensureUploadActive(upload);
  if (upload.completed_item || !Number.isInteger(part) || part < 1 || remaining <= 0 ||
      !Buffer.isBuffer(content) || content.length !== Math.min(remaining, partBytes)) {
    throw new BadRequestException('Invalid upload part');
  }
}

async function exactMultipartIds(id: string) {
  const matching: string[] = [];
  let KeyMarker: string | undefined;
  let UploadIdMarker: string | undefined;
  for (;;) {
    const response = await s3.send(new ListMultipartUploadsCommand({ Bucket: bucket, Prefix: id, KeyMarker, UploadIdMarker }));
    for (const upload of response.Uploads ?? []) {
      if (upload.Key === id && upload.UploadId) matching.push(upload.UploadId);
    }
    if (!response.IsTruncated) return matching;
    if (!response.NextKeyMarker || (KeyMarker === response.NextKeyMarker && UploadIdMarker === response.NextUploadIdMarker)) {
      throw new ServiceUnavailableException('Storage did not advance the multipart page marker');
    }
    KeyMarker = response.NextKeyMarker;
    UploadIdMarker = response.NextUploadIdMarker;
  }
}

async function initializeMultipart(db: Pool, owner: string, id: string, part: number, content: unknown,internal=false) {
  await transaction(db, async tx => {
    const upload = await lockedUpload(tx, owner, id,internal);
    validatePart(upload, part, content);
    if (upload.multipart_id) return;
    const recovered = (await exactMultipartIds(id))[0];
    const multipart = recovered ? null : await s3.send(new CreateMultipartUploadCommand({
      Bucket: bucket, Key: id, ContentType: 'application/octet-stream',
    }));
    const multipartId = recovered ?? multipart?.UploadId;
    if (!multipartId) throw new ServiceUnavailableException('Storage could not start the upload');
    await tx.query('UPDATE upload_sessions SET multipart_id = $2 WHERE id = $1', [id, multipartId]);
  });
}

export async function putPart(db: Pool, owner: string, id: string, part: number, content: unknown,internal=false) {
  await initializeMultipart(db, owner, id, part, content,internal);
  return transaction(db, async tx => {
    const upload = await lockedUpload(tx, owner, id,internal);
    validatePart(upload, part, content);
    if (!upload.multipart_id) throw new ServiceUnavailableException('Storage could not start the upload');
    const checksum = createHash('sha256').update(content).digest('hex');
    const previous = await tx.query<{ sha256: string }>(
      'SELECT sha256 FROM upload_parts WHERE upload_id = $1 AND number = $2', [id, part],
    );
    if (previous.rowCount) {
      if (previous.rows[0].sha256 !== checksum) throw new ConflictException('Upload part differs from the saved part');
    } else {
      const result = await s3.send(new UploadPartCommand({
        Bucket: bucket, Key: id, UploadId: upload.multipart_id, PartNumber: part, Body: content,
      }));
      if (!result.ETag) throw new ServiceUnavailableException('Storage did not acknowledge the part');
      await tx.query('INSERT INTO upload_parts VALUES ($1,$2,$3,$4)', [id, part, result.ETag, checksum]);
    }
    await tx.query("UPDATE upload_sessions SET expires_at = now() + interval '24 hours' WHERE id = $1", [id]);
  });
}

export function finishUpload(db: Pool, owner: string, id: string, backup = false, guard?: (tx: PoolClient) => Promise<void>, after?: (tx:PoolClient,itemId:string)=>Promise<void>) {
  return accountTransaction(db,owner,tx=>finishUploadInTransaction(tx,owner,id,backup,guard,after));
}

// Called only by the server under the same account lock as folder publication.
export async function finishUploadInTransaction(tx:PoolClient,owner:string,id:string,backup=false,
  guard?:(tx:PoolClient)=>Promise<void>,after?:(tx:PoolClient,itemId:string)=>Promise<void>,internal=false){
    const upload = await lockedUpload(tx, owner, id,internal);
    if (guard) await guard(tx);
    if (upload.completed_item) return upload.backup_duplicate
      ? { id: upload.completed_item, duplicate: true }
      : { id: upload.completed_item };
    ensureUploadActive(upload);
    const { rows } = await tx.query('SELECT number, etag, sha256 FROM upload_parts WHERE upload_id = $1 ORDER BY number', [id]);
    const bytes = Number(upload.bytes);
    if (rows.length !== Math.ceil(bytes / partBytes)) throw new ConflictException('Upload has missing parts');
    // Fixed-size parts use server-computed SHA-256 digests.
    const fingerprint = createHash('sha256').update(rows.map(p => p.sha256).join('')).digest('hex');
    if (backup && !upload.target_item_id && !upload.parent_id) {
      const match = await tx.query(
        `SELECT d.id, d.object_key FROM drive_items d JOIN drive_file_versions v
         ON v.owner_id=d.owner_id AND v.object_key=d.object_key AND v.item_id=d.id
         WHERE d.owner_id=$1 AND d.parent_id IS NULL AND d.trashed_at IS NULL
           AND d.bytes=$2 AND v.part_fingerprint=$3 LIMIT 1`, [owner, bytes, fingerprint]);
      if (match.rowCount) {
        // A database fingerprint alone is not proof that the stored object still exists.
        const existing = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: match.rows[0].object_key }))
          .catch(error => {
            if (storageStatus(error) === 404) return null;
            throw error;
          });
        if (existing?.ContentLength === bytes) {
          await removeUploadData(upload);
          // Retain a completion receipt so a lost response can be retried safely.
          await tx.query('UPDATE upload_sessions SET completed_item = $2, backup_duplicate = true, multipart_id = NULL WHERE id = $1',
            [id, match.rows[0].id]);
          return { id: match.rows[0].id, duplicate: true };
        }
      }
    }
    let itemId = upload.target_item_id;
    if (itemId) {
      if ((await liveItem(tx, owner, itemId))?.kind !== 'file') throw new NotFoundException('File unavailable');
    } else {
      await ensureFolder(tx, owner, upload.parent_id);
      const item = await tx.query(
        "INSERT INTO drive_items (owner_id,parent_id,name,kind,object_key,bytes) VALUES ($1,$2,$3,'file',$4,$5) ON CONFLICT DO NOTHING RETURNING id",
        [owner, upload.parent_id, upload.name, id, bytes],
      );
      if (!item.rowCount) throw new ConflictException('That name is already in use');
      itemId = item.rows[0].id as string;
    }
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
    await tx.query(
      'INSERT INTO drive_file_versions (owner_id, item_id, object_key, bytes, part_fingerprint) VALUES ($1,$2,$3,$4,$5)',
      [owner, itemId, id, bytes, fingerprint],
    );
    if (upload.target_item_id) {
      await tx.query('UPDATE drive_items SET object_key = $3, bytes = $4 WHERE owner_id = $1 AND id = $2', [owner, itemId, id, bytes]);
    }
    await tx.query('UPDATE users SET used_bytes = used_bytes + $1 WHERE id = $2', [bytes, owner]);
    await tx.query('UPDATE upload_sessions SET completed_item = $1 WHERE id = $2', [itemId, id]);
    if(after)await after(tx,itemId);
    return { id: itemId };
}

async function removeUploadData(upload: Upload) {
  const key = { Bucket: bucket, Key: upload.id };
  const multipartIds = upload.multipart_id ? [upload.multipart_id] :
    Number(upload.bytes) > 0 ? await exactMultipartIds(upload.id) : [];
  for (const uploadId of multipartIds) {
    await s3.send(new AbortMultipartUploadCommand({ ...key, UploadId: uploadId })).catch(error => {
      if (storageStatus(error) !== 404) throw error;
    });
  }
  await s3.send(new DeleteObjectCommand(key));
}

async function discardUpload(tx: PoolClient, upload: Upload) {
  await removeUploadData(upload);
  await tx.query('DELETE FROM upload_sessions WHERE id = $1', [upload.id]);
}

export function cancelUpload(db: Pool, owner: string, id: string,internal=false) {
  return transaction(db, async tx => {
    const upload = await lockedUpload(tx, owner, id,internal);
    if (upload.completed_item) throw new ConflictException('Upload already completed');
    await discardUpload(tx, upload);
  });
}

export function expireUpload(db: Pool, owner: string, id: string) {
  return transaction(db, async tx => {
    const result = await tx.query<Upload>(
      'SELECT * FROM upload_sessions WHERE owner_id = $1 AND id = $2 AND completed_item IS NULL AND expires_at <= now() FOR UPDATE',
      [owner, id],
    );
    if (!result.rowCount) return false;
    await discardUpload(tx, result.rows[0]);
    return true;
  });
}

export function headObject(key: string) {
  return s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
}

export async function readObject(key: string, range?: string) {
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: range }));
  if (!result.Body) throw new ServiceUnavailableException('File data unavailable');
  return result;
}

export async function download(db: Pool, owner: string, id: string) {
  const item = await liveItem(db, owner, id);
  if (item?.kind !== 'file' || !item.object_key) throw new NotFoundException('File unavailable');
  await recordVaultRequest(db,owner,item.name);
  const result = await readObject(item.object_key);
  return { name: item.name, body: result.Body, length: result.ContentLength };
}

// Stream one file through the existing quota-reserved multipart path. A copy
// has its own version and bytes, never an alias to an object that may disappear.
let driveCopyActive=0;
export async function copyDriveFile(db:Pool,owner:string,id:string,name:string,expected:unknown){
  if(driveCopyActive>=2)throw new ServiceUnavailableException('Copy queue busy. Try again.');
  driveCopyActive++;
  let session:string|undefined;
  try{
    const source=await liveItem(db,owner,id);
    if(source?.kind!=='file'||!source.object_key)throw new NotFoundException('File unavailable');
    guardRevision(source,expected);
    const bytes=Number(source.bytes);
    if(bytes>512*1024*1024)throw new BadRequestException('Copy supports files up to 512 MiB');
    session=(await startUpload(db,owner,source.parent_id,name,bytes,null,true)).id;
    await recordVaultRequest(db,owner,source.name);
    const object=await readObject(source.object_key);
    const uploadId=session;
    await streamDavParts(object.Body as Readable,bytes,partBytes,(part,data)=>putPart(db,owner,uploadId,part,data,true));
    const result=await accountTransaction(db,owner,async tx=>{
      const current=await liveItem(tx,owner,id);
      if(!current||current.revision!==source.revision)throw new ConflictException('Source changed during copy');
      const done=await finishUploadInTransaction(tx,owner,uploadId,false,undefined,undefined,true);
      await tx.query('DELETE FROM upload_sessions WHERE owner_id=$1 AND id=$2 AND internal_copy',[owner,uploadId]);
      return (await tx.query('SELECT '+fields+' FROM drive_items WHERE owner_id=$1 AND id=$2',[owner,done.id])).rows[0];
    });
    session=undefined;
    return result;
  }finally{
    if(session)await cancelUpload(db,owner,session,true).catch(()=>{ /* Expiry cleanup retains the reservation until safe. */ });
    driveCopyActive--;
  }
}
