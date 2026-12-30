import test from 'node:test';
import assert from 'node:assert/strict';
import { S3Client, HeadObjectCommand, AbortMultipartUploadCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import type { Pool } from 'pg';
import { finishUpload } from '../apps/api/src/storage';

test('backup duplicate completion is durable and retries do not touch storage or charge quota', async t => {
  const upload = {
    id: 'upload', owner_id: 'owner', parent_id: null, name: 'copy.jpg',
    bytes: '16', multipart_id: 'multipart', completed_item: null as string | null,
    backup_duplicate: false, target_item_id: null, expires_at: new Date(Date.now() + 60000),
  };
  const commands: string[] = [];
  t.mock.method(S3Client.prototype, 'send', async (command: unknown) => {
    if (command instanceof HeadObjectCommand) {
      assert.equal(command.input.Key, 'original-object');
      commands.push('head');
      return { ContentLength: 16 };
    }
    if (command instanceof AbortMultipartUploadCommand) {
      assert.equal(command.input.Key, upload.id);
      commands.push('abort');
      return {};
    }
    if (command instanceof DeleteObjectCommand) {
      assert.equal(command.input.Key, upload.id);
      commands.push('delete');
      return {};
    }
    assert.fail('Unexpected storage request');
  });
  const queries: string[] = [];
  const db = {
    connect: async () => ({
      query: async (sql: string, params?: unknown[]) => {
        queries.push(sql);
        if (sql.includes('SELECT * FROM upload_sessions')) return { rowCount: 1, rows: [{ ...upload }] };
        if (sql.includes('SELECT number, etag')) return { rows: [{ number: 1, etag: 'etag', sha256: 'abc' }] };
        if (sql.includes('JOIN drive_file_versions')) return { rowCount: 1, rows: [{ id: 'original', object_key: 'original-object' }] };
        if (sql.includes('backup_duplicate = true')) {
          assert.deepEqual(params, ['upload', 'original']);
          upload.completed_item = 'original';
          upload.backup_duplicate = true;
          return {};
        }
        if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql) || sql.startsWith('SELECT id FROM users')) return {};
        assert.fail('Unexpected query: ' + sql);
      },
      release() {},
    }),
  } as unknown as Pool;

  const result = await finishUpload(db, 'owner', 'upload', true);
  assert.deepEqual(result, { id: 'original', duplicate: true });
  assert.deepEqual(commands, ['head', 'abort', 'delete']);
  assert.ok(queries.includes('COMMIT'));
  const retry = await finishUpload(db, 'owner', 'upload', true);
  assert.deepEqual(retry, result);
  assert.deepEqual(commands, ['head', 'abort', 'delete']);
});
