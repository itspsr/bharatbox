import contract from '../portable/contract.cjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function request(path, { method = 'GET', body, cookie, backup, status = 200 } = {}) {
  const headers = { Origin: base };
  if (backup) headers['X-BharatBox-Backup'] = '1';
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json';
  const response = await fetch(base + '/api/' + path, {
    method,
    headers,
    body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)),
  });
  assert.equal(response.status, status, `${method} /api/${path} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

function cookieFrom(response) {
  const header = response.headers.get('set-cookie');
  assert.ok(header, 'Expected a cookie');
  return header.split(';')[0];
}

async function signUp() {
  const response = await request('auth/signup', {
    method: 'POST', body: { email: randomUUID() + '@example.test', password: randomUUID() }, status: 201,
  });
  return cookieFrom(response);
}

async function folder(cookie, name, parent) {
  return (await request('drive/folders', { method: 'POST', body: { name, parent }, cookie, status: 201 })).json();
}

async function upload(cookie, { name, content, parent, fileId, backup, retryComplete }) {
  const start = await request('drive/uploads', {
    method: 'POST', body: { name, bytes: content.length, parent, fileId }, cookie, status: 201,
  });
  const { id } = await start.json();
  await request(`drive/uploads/${id}/parts/1`, { method: 'PUT', body: content, cookie, status: 204 });
  const complete = await request(`drive/uploads/${id}/complete`, { method: 'POST', cookie, backup });
  const result = await complete.json();
  if (retryComplete) {
    const retry = await request(`drive/uploads/${id}/complete`, { method: 'POST', cookie, backup });
    assert.deepEqual(await retry.json(), result, 'completion receipt should survive a lost response');
    const receipt = await (await request(`drive/uploads?id=${id}`, { cookie })).json();
    assert.equal(receipt[0].completed_item, result.id);
  }
  return result;
}

async function bytes(path, cookie) {
  return Buffer.from(await (await request(path, { cookie })).arrayBuffer());
}

function changeItem(cookie, id, body, status = 200) {
  return request(`drive/items/${id}`, { method: 'PATCH', body, cookie, status });
}

function trash(cookie, id, status = 204) {
  return request(`drive/items/${id}/trash`, { method: 'POST', cookie, status });
}

function restore(cookie, id, body = {}, status = 200) {
  return request(`drive/items/${id}/restore`, { method: 'POST', body, cookie, status });
}

async function search(cookie, query) {
  const response = await request('drive/search?q=' + encodeURIComponent(query), { cookie });
  const { items } = await response.json();
  return items;
}

test('Drive hierarchy enforces ownership, prevents cycles, and restores visibility without restoring independently trashed descendants', async () => {
  const owner = await signUp();
  await contract(base,{Cookie:owner});
  const stranger = await signUp();
  const original = await folder(owner, 'Original');
  const destination = await folder(owner, 'Destination');
  const hidden = await folder(owner, 'Independently trashed', original.id);
  const visible = await folder(owner, 'Current branch', original.id);
  const outside = await folder(stranger, 'Other account');
  const originalData = Buffer.from('recursive trash visibility');
  const file = await upload(owner, { name: 'Roadmap.txt', content: originalData, parent: visible.id });

  await changeItem(stranger, file.id, { name: 'Unowned.txt' }, 404);
  await changeItem(owner, file.id, { parent: outside.id }, 400);
  await changeItem(owner, original.id, { parent: visible.id }, 409);
  await changeItem(owner, file.id, { name: 'Updated roadmap.txt' });
  await changeItem(owner, original.id, { name: 'Archive', parent: destination.id });
  assert.deepEqual((await search(owner, 'updated ROADMAP')).map(item => item.id), [file.id]);
  assert.deepEqual(await search(stranger, 'roadmap'), []);
  assert.deepEqual(await bytes(`drive/files/${file.id}`, owner), originalData);
  // Star and undo use an owner-scoped revision. A stale tab cannot reverse a newer edit.
  const current=(await search(owner,'updated ROADMAP'))[0];
  await changeItem(stranger,file.id,{starred:true,revision:current.revision},404);
  const starred=await (await changeItem(owner,file.id,{starred:true,revision:current.revision})).json();
  assert.equal(starred.starred,true);
  await changeItem(owner,file.id,{starred:false,revision:current.revision},409);
  const unstarred=await (await changeItem(owner,file.id,{starred:false,revision:starred.revision})).json();
  assert.equal(unstarred.starred,false);
  const copyPath=`drive/items/${file.id}/copy`;
  await request(copyPath,{method:'POST',cookie:stranger,body:{name:'Private copy.txt'},status:404});
  await request(copyPath,{method:'POST',cookie:owner,body:{name:'../invalid'},status:400});
  await request(copyPath,{method:'POST',cookie:owner,body:{name:'Stale copy.txt',revision:current.revision},status:409});
  const copied=await (await request(copyPath,{method:'POST',cookie:owner,body:{name:'Separate copy.txt',revision:unstarred.revision},status:201})).json();
  assert.notEqual(copied.id,file.id);
  assert.deepEqual(await bytes(`drive/files/${copied.id}`,owner),originalData);
  await request(copyPath,{method:'POST',cookie:owner,body:{name:copied.name},status:409});
  await request(`drive/items/${copied.id}/trash`,{method:'POST',cookie:owner,body:{revision:copied.revision},status:204});
  await request(`drive/files/${copied.id}`,{cookie:owner,status:404});
  await request(`drive/items/${copied.id}/restore`,{method:'POST',cookie:owner,body:{revision:copied.revision},status:409});
  await request(`drive/items/${copied.id}/restore`,{method:'POST',cookie:owner,body:{revision:copied.revision+1},status:200});
  assert.deepEqual(await bytes(`drive/files/${copied.id}`,owner),originalData);

  await trash(owner, hidden.id);
  await trash(owner, original.id);
  assert.deepEqual(await search(owner, 'roadmap'), []);
  await request(`drive/files/${file.id}`, { cookie: owner, status: 404 });
  const trashed = (await (await request('drive/trash', { cookie: owner })).json()).map(item => item.id);
  assert.ok(trashed.includes(original.id));
  assert.ok(!trashed.includes(file.id));

  const conflicting = await folder(owner, 'Archive', destination.id);
  await restore(owner, original.id, {}, 409);
  await restore(owner, original.id, { parent: null });
  assert.deepEqual((await search(owner, 'roadmap')).map(item => item.id), [file.id]);
  assert.deepEqual(await search(owner, 'independently trashed'), []);
  assert.deepEqual(await bytes(`drive/files/${file.id}`, owner), originalData);
  const remaining = (await (await request('drive/trash', { cookie: owner })).json()).map(item => item.id);
  assert.ok(remaining.includes(hidden.id));
  assert.ok(!remaining.includes(original.id));
  assert.ok(!remaining.includes(conflicting.id));
});

test('Drive version history keeps immutable bytes, charges retained versions, and restores the prior version', async () => {
  const owner = await signUp();
  const stranger = await signUp();
  const first = Buffer.from('first immutable version');
  const second = Buffer.from('replacement version');
  const file = await upload(owner, { name: 'History.txt', content: first });
  const versionPath = `drive/files/${file.id}/versions`;
  const original = await (await request(versionPath, { cookie: owner })).json();
  assert.equal(original.length, 1);
  assert.equal(original[0].current, true);
  const changed = await upload(owner, { name: 'History.txt', content: second, fileId: file.id });
  assert.equal(changed.id, file.id);
  await request(versionPath, { cookie: stranger, status: 404 });
  const versions = await (await request(versionPath, { cookie: owner })).json();
  assert.equal(versions.length, 2);
  assert.equal(versions[0].current, true);
  assert.equal(versions[0].bytes, String(second.length));
  assert.equal(versions[1].id, original[0].id);
  assert.equal(versions[1].current, false);
  assert.deepEqual(await bytes(versionPath + '/' + original[0].id, owner), first);
  assert.deepEqual(await bytes(`drive/files/${file.id}`, owner), second);
  assert.equal((await (await request('account', { cookie: owner })).json()).used_bytes, String(first.length + second.length));

  await request(versionPath + '/' + original[0].id + '/restore', { method: 'POST', cookie: owner });
  assert.deepEqual(await bytes(`drive/files/${file.id}`, owner), first);
  assert.deepEqual(await bytes(versionPath + '/' + versions[0].id, owner), second);
  assert.equal((await (await request('account', { cookie: owner })).json()).used_bytes, String(first.length + second.length));

  // Backup deduplication shares these fixtures to respect the signup limit.
  {
    const content = Buffer.from('backup test');
    const first = await upload(owner, { name: 'first.jpg', content, backup: true });
    const second = await upload(owner, { name: 'second.jpg', content, backup: true, retryComplete: true });
    assert.equal(second.id, first.id);
    assert.equal(second.duplicate, true);
    assert.notEqual((await upload(owner, { name: 'manual.jpg', content })).id, first.id);
    assert.notEqual((await upload(stranger, { name: 'other.jpg', content, backup: true })).id, first.id);
  }
});

test('Drive previews allow bounded text and verified raster files and reject active content', async () => {
  const owner = await signUp();
  const stranger = await signUp();
  const content = Buffer.from('BharatBox preview\nwith Unicode: नमस्ते');
  const textFile = await upload(owner, { name: 'Read me.txt', content });
  const previewPath = `drive/files/${textFile.id}/preview`;
  const preview = await request(previewPath, { cookie: owner });
  assert.deepEqual(await preview.json(), { text: content.toString('utf8') });
  assert.equal(preview.headers.get('x-content-type-options'), 'nosniff');
  await request(previewPath, { cookie: stranger, status: 404 });

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>');
  const disguised = await upload(owner, { name: 'Disguised.png', content: svg });
  await request(`drive/files/${disguised.id}/preview`, { cookie: owner, status: 415 });
  assert.deepEqual(await bytes(`drive/files/${disguised.id}`, owner), svg);
  const tooLarge = await upload(owner, { name: 'Oversize.txt', content: Buffer.alloc(512 * 1024 + 1, 0x61) });
  await request(`drive/files/${tooLarge.id}/preview`, { cookie: owner, status: 415 });

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1sAAAAASUVORK5CYII=', 'base64');
  const image = await upload(owner, { name: 'Pixel.png', content: png });
  const imagePreview = await request(`drive/files/${image.id}/preview`, { cookie: owner });
  assert.equal(imagePreview.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await imagePreview.arrayBuffer()), png);
});

test('Drive shares enforce passwords and recheck grant revocation, expiry, and ancestor visibility', async () => {
  const owner = await signUp();
  const stranger = await signUp();
  const parent = await folder(owner, 'Share folder');
  const content = Buffer.from('private but shareable text');
  const file = await upload(owner, { name: 'Shared.txt', content, parent: parent.id });
  const manage = `drive/items/${file.id}/shares`;
  const create = async body => (await (await request(manage, { method: 'POST', body, cookie: owner, status: 201 })).json());
  const open = (token, password, status = 200) => request('public/shares/open', { method: 'POST', body: { token, password }, status });
  await request(manage, { cookie: stranger, status: 404 });

  const limited = await create({downloadLimit: 1});
  const allowed = await open(limited.token);
  const downloadPath = 'public/shares/grants/' + (await allowed.json()).grantId;
  const grantCookie = cookieFrom(allowed);
  await request(downloadPath + '/preview', {cookie:grantCookie,status:404});
  assert.deepEqual(await bytes(downloadPath + '/download',grantCookie),content);
  await request(downloadPath + '/download', {cookie:grantCookie,status:404});
  await open(limited.token,undefined,404);
  await request('drive/shares/' + limited.id,{method:'DELETE',cookie:owner,status:204});
  const password = randomUUID();
  const share = await create({ password });
  assert.match(share.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(share.passwordProtected, true);
  const shares = await (await request(manage, { cookie: owner })).json();
  assert.equal(shares[0].id, share.id);
  assert.ok(!Object.hasOwn(shares[0], 'token'));
  assert.ok(!Object.hasOwn(shares[0], 'password'));
  const missing = await open(share.token, undefined, 401);
  assert.equal((await missing.json()).code, 'SHARE_PASSWORD_REQUIRED');
  const incorrect = await open(share.token, randomUUID(), 401);
  assert.equal((await incorrect.json()).code, 'INVALID_SHARE_PASSWORD');
  const opened = await open(share.token, password);
  const { grantId } = await opened.json();
  const grant = 'public/shares/grants/' + grantId;
  const cookie = cookieFrom(opened);
  const setCookie = opened.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/i);
  assert.ok(setCookie.includes('Path=/api/' + grant));
  await request(grant + '/download', { status: 404 });
  assert.deepEqual(await bytes(grant + '/download', cookie), content);
  assert.deepEqual(await (await request(grant + '/preview', { cookie })).json(), { text: content.toString('utf8') });

  await request('drive/shares/' + share.id, { method: 'DELETE', cookie: owner, status: 204 });
  await open(share.token, password, 404);
  await request(grant + '/download', { cookie, status: 404 });

  const expiresAt = new Date(Date.now() + 4_000).toISOString();
  const expiring = await create({ expiresAt });
  const expiringOpen = await open(expiring.token);
  const expiringCookie = cookieFrom(expiringOpen);
  const { grantId: expiringGrant } = await expiringOpen.json();
  await setTimeout(Math.max(0, Date.parse(expiresAt) - Date.now()) + 100);
  await open(expiring.token, undefined, 404);
  await request(`public/shares/grants/${expiringGrant}/download`, { cookie: expiringCookie, status: 404 });

  const hidden = await create({});
  const active = await open(hidden.token);
  const hiddenCookie = cookieFrom(active);
  const { grantId: hiddenGrant } = await active.json();
  await trash(owner, parent.id);
  await open(hidden.token, undefined, 404);
  await request(`public/shares/grants/${hiddenGrant}/download`, { cookie: hiddenCookie, status: 404 });
});

async function database(script) {
  if (process.env.DATABASE_URL) {
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
      await client.query(script);
    } finally {
      await client.end();
    }
    return;
  }
  execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', 'bharatbox', '-d', 'bharatbox'], {
    input: script,
  });
}

test('Drive migration backfills exactly one current version for an existing file and preserves byte accounting', async () => {
  const fixture = await readFile(new URL('./fixtures/drive-v1-schema.sql', import.meta.url), 'utf8');
  const schema = await readFile(new URL('../apps/api/src/schema.sql', import.meta.url), 'utf8');
  const name = 'legacy_' + randomUUID().replace(/-/g, '');
  const [owner, folder, file, oldUpload] = Array.from({ length: 4 }, () => randomUUID());

  // The test schema exists only inside this transaction, leaving the service schema untouched.
  await database(`
    BEGIN;
    CREATE SCHEMA ${name};
    SET LOCAL search_path TO ${name}, public;
    ${fixture}
    INSERT INTO users (id, email, password_hash, used_bytes)
      VALUES ('${owner}', 'migration@example.test', 'migration-test', 42);
    INSERT INTO drive_items (id, owner_id, name) VALUES ('${folder}', '${owner}', 'Legacy folder');
    INSERT INTO drive_items (id, owner_id, parent_id, name, kind, object_key, bytes)
      VALUES ('${file}', '${owner}', '${folder}', 'Existing.txt', 'file', '${oldUpload}', 42);
    INSERT INTO upload_sessions (id, owner_id, name, bytes, completed_item)
      VALUES ('${oldUpload}', '${owner}', 'Existing.txt', 42, '${file}');
    ${schema}
    ${schema}
    DO $$
    BEGIN
      IF (SELECT count(*) FROM drive_file_versions WHERE owner_id = '${owner}') <> 1
        OR NOT EXISTS (
          SELECT 1 FROM drive_file_versions version JOIN drive_items item ON item.id = version.item_id
          WHERE item.id = '${file}' AND item.parent_id = '${folder}' AND item.object_key = version.object_key
            AND version.object_key = '${oldUpload}' AND version.bytes = 42 AND item.bytes = 42
        )
        OR NOT EXISTS (SELECT 1 FROM users WHERE id = '${owner}' AND used_bytes = 42)
        OR NOT EXISTS (SELECT 1 FROM upload_sessions WHERE id = '${oldUpload}' AND completed_item = '${file}')
      THEN RAISE EXCEPTION 'Drive version migration changed existing data or quota accounting';
      END IF;
    END $$;
    ROLLBACK;
  `);
});

function storedMultipartCount(id) {
  const inspect = `
    const { ListMultipartUploadsCommand, S3Client } = require('@aws-sdk/client-s3');
    const provider = new S3Client({
      region: process.env.AWS_REGION ?? 'us-east-1',
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: process.env.S3_PATH_STYLE === 'true',
    });
    (async () => {
      const id = process.argv[1];
      const result = await provider.send(new ListMultipartUploadsCommand({
        Bucket: process.env.S3_BUCKET ?? 'bharatbox', Prefix: id,
      }));
      console.log((result.Uploads ?? []).filter(upload => upload.Key === id).length);
    })().catch(error => { console.error(error.name); process.exitCode = 1; }).finally(() => provider.destroy());
  `;
  const command = process.env.DATABASE_URL
    ? [process.execPath, ['-e', inspect, id]]
    : ['docker', ['compose', 'exec', '-T', 'api', 'bharatbox-api', 'node', '-e', inspect, id]];
  return Number(execFileSync(command[0], command[1], { encoding: 'utf8' }).trim());
}

test('Drive worker aborts an expired multipart upload and releases its reserved quota', async () => {
  const owner = await signUp();
  const quota = 2 ** 30;
  const begin = (name, status = 201) => request('drive/uploads', { method: 'POST', body: { name, bytes: quota }, cookie: owner, status });
  const abandoned = await (await begin('Worker will cancel.bin')).json();
  assert.match(abandoned.id, /^[a-f0-9-]{36}$/);
  await request(`drive/uploads/${abandoned.id}/parts/1`, {
    method: 'PUT', body: Buffer.alloc(abandoned.partBytes, 0x71), cookie: owner, status: 204,
  });
  await begin('Quota still reserved.bin', 409);
  assert.equal(storedMultipartCount(abandoned.id), 1);
  await database(`UPDATE upload_sessions SET expires_at = now() - interval '1 second' WHERE id = '${abandoned.id}'`);

  // Inspect storage accounting rather than trusting the UI to hide an expired row.
  const deadline = Date.now() + 20_000;
  let released = false;
  while (Date.now() < deadline) {
    const response = await fetch(base + '/api/drive/uploads', {
      method: 'POST',
      headers: { Origin: base, Cookie: owner, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Quota released.bin', bytes: quota }),
    });
    if (response.status === 201) {
      const { id } = await response.json();
      await request(`drive/uploads/${id}`, { method: 'DELETE', cookie: owner, status: 204 });
      released = true;
      break;
    }
    assert.equal(response.status, 409);
    await response.arrayBuffer();
    await setTimeout(500);
  }
  assert.equal(released, true, 'worker should release reserved multipart quota within 20 seconds');
  assert.equal(storedMultipartCount(abandoned.id), 0);
  await request('drive/uploads?id=' + abandoned.id, { cookie: owner, status: 404 });
});

test('Video playback supports seeking and suffix ranges', async () => {
  const cookie = await signUp();
  const content = Buffer.from('abcdefghij');
  const file = await upload(cookie, { name: 'clip.mp4', content });
  const url = base+'/api/drive/files/'+file.id+'/video';
  for (const [range, expected] of [['bytes=2-4','cde'],['bytes=-3','hij'],['bytes=6-','ghij']]) {
    const response = await fetch(url,{headers:{Cookie:cookie,Origin:base,Range:range}});
    assert.equal(response.status,206);
    assert.equal(await response.text(),expected);
  }
  const invalid = await fetch(url,{headers:{Cookie:cookie,Origin:base,Range:'bytes=11-'}});
  assert.equal(invalid.status,416);
});
