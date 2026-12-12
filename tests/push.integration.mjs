import assert from 'node:assert/strict';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function request(path, cookie, { method = 'GET', body } = {}) {
  const headers = { Origin: base };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  return fetch(base + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
}

async function signup() {
  const response = await request('auth/signup', null, {
    method: 'POST', body: { email: randomUUID() + '@example.test', password: randomBytes(18).toString('hex') },
  });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';')[0];
}

test('push subscriptions stay scoped to one authenticated owner', async () => {
  assert.equal((await request('push/config')).status, 401);
  const owner = await signup();
  const other = await signup();
  const config = await request('push/config', owner);
  assert.equal(config.status, 200);
  const publicKey = (await config.json()).publicKey;
  assert.match(publicKey, /^[A-Za-z0-9_-]{87}$/);

  const endpoint = 'https://fcm.googleapis.com/fcm/send/test-' + randomUUID();
  const keys = {
    p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
    auth: randomBytes(16).toString('base64url'),
  };
  const subscribe = (cookie, body = { endpoint, keys }) =>
    request('push/subscriptions', cookie, { method: 'POST', body });
  const status = async cookie => {
    const response = await request('push/subscriptions/status', cookie, { method: 'POST', body: { endpoint } });
    assert.equal(response.status, 200);
    return response.json();
  };
  const remove = cookie => request('push/subscriptions', cookie, { method: 'DELETE', body: { endpoint } });

  assert.equal((await subscribe(null)).status, 401);
  assert.equal((await subscribe(owner, { endpoint: 'https://example.test', keys })).status, 400);
  assert.equal((await subscribe(owner, { endpoint, keys: { ...keys, p256dh: 'unusable' } })).status, 400);
  assert.equal((await subscribe(owner)).status, 204);
  assert.equal((await subscribe(owner)).status, 204);
  assert.deepEqual(await status(owner), { enabled: true });
  assert.deepEqual(await status(other), { enabled: false });
  assert.equal((await subscribe(other)).status, 409);
  assert.equal((await remove(other)).status, 204);
  assert.deepEqual(await status(owner), { enabled: true });
  assert.equal((await remove(owner)).status, 204);
  assert.deepEqual(await status(owner), { enabled: false });
});
