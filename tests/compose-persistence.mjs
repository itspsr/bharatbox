import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { totp } from './totp.mjs';

const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function api(path, { method = 'GET', body, cookie, status = 200 } = {}) {
  // Containers are replaced between requests. Never reuse their sockets.
  const headers = { Origin: base, Connection: 'close' };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json';
  const endpoint = '/api/' + path;
  const response = await fetch(base + endpoint, {
    method,
    headers,
    body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)),
  }).catch(error => {
    throw new Error(`${method} ${endpoint} failed: ${error.cause?.code ?? error.message}`, { cause: error });
  });
  assert.equal(response.status, status, `${method} ${endpoint} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

test('Compose container recreation preserves auth encryption, database rows, and object bytes', async () => {
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() };
  const signup = await api('auth/signup', { method: 'POST', body: credentials, status: 201 });
  const cookie = signup.headers.get('set-cookie').split(';')[0];
  const setup = await api('auth/totp/setup', { method: 'POST', body: { password: credentials.password }, cookie });
  const { secret } = await setup.json();
  const enrollmentTime = Date.now();
  await api('auth/totp/enable', { method: 'POST', body: { code: totp(secret, enrollmentTime) }, cookie });

  const content = Buffer.from('BharatBox Compose persistence test\n');
  const fileName = 'persisted-' + randomUUID() + '.txt';
  const upload = await api('drive/uploads', {
    method: 'POST', body: { name: fileName, bytes: content.length }, cookie, status: 201,
  });
  const { id: uploadId } = await upload.json();
  await api('drive/uploads/' + uploadId + '/parts/1', { method: 'PUT', body: content, cookie, status: 204 });
  const completed = await api('drive/uploads/' + uploadId + '/complete', { method: 'POST', cookie });
  const { id: fileId } = await completed.json();

  execFileSync('docker', ['compose', 'up', '--wait', '--force-recreate'], { stdio: 'inherit' });

  const codeTime = Math.max(Date.now(), enrollmentTime + 30_000);
  const login = await api('auth/login', { method: 'POST', body: { ...credentials, code: totp(secret, codeTime) } });
  const nextCookie = login.headers.get('set-cookie').split(';')[0];
  const items = await (await api('drive/items', { cookie: nextCookie })).json();
  assert.ok(items.some(item => item.id === fileId && item.name === fileName));
  const downloaded = await api('drive/files/' + fileId, { cookie: nextCookie });
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), content);
});
