import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';

const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function request(path, { method = 'GET', body, cookie, origin = base } = {}) {
  const headers = { Origin: origin };
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  return fetch(base + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
}

test('signup, login, folders, isolation, and session revocation', async () => {
  const password = 'test passphrase 12345';
  const email = randomUUID() + '@example.test';
  const credentials = { email, password };
  assert.equal((await request('health')).status, 200);
  assert.equal((await request('account')).status, 401);
  assert.equal((await request('auth/signup', { method: 'POST', body: credentials, origin: 'https://example.test' })).status, 403);
  const signup = await request('auth/signup', { method: 'POST', body: credentials });
  assert.equal(signup.status, 201);
  const cookie = signup.headers.get('set-cookie').split(';')[0];
  assert.match(signup.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await request('auth/login', { method: 'POST', body: { email, password: 'incorrect password' } })).status, 401);
  const login = await request('auth/login', { method: 'POST', body: credentials });
  assert.equal(login.status, 200);
  const create = await request('drive/folders', { method: 'POST', cookie, body: { name: 'Documents' } });
  assert.equal(create.status, 201);
  const { id } = await create.json();
  assert.equal((await request('drive/folders', { method: 'POST', cookie, body: { name: 'documents' } })).status, 409);
  assert.equal((await request('drive/folders', { method: 'POST', cookie, body: { name: 'Notes', parent: id } })).status, 201);
  assert.equal((await (await request('drive/items?parent=' + id, { cookie })).json())[0].name, 'Notes');
  const stranger = await request('auth/signup', { method: 'POST', body: { email: randomUUID() + '@example.test', password } });
  assert.equal(stranger.status, 201);
  const strangerCookie = stranger.headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await request('drive/items', { cookie: strangerCookie })).json(), []);
  assert.equal((await request('drive/items?parent=' + id, { cookie: strangerCookie })).status, 400);
  assert.equal((await request('auth/session', { method: 'DELETE', cookie })).status, 204);
  assert.equal((await request('account', { cookie })).status, 401);
});

test('multipart resumes, verifies quota and ownership, and downloads identical bytes', async () => {
  const password = 'test fixture passphrase';
  async function createAccount() {
    const result = await request('auth/signup', { method: 'POST', body: { email: randomUUID() + '@example.test', password } });
    assert.equal(result.status, 201);
    return result.headers.get('set-cookie').split(';')[0];
  }
  const cookie = await createAccount();
  const stranger = await createAccount();
  const start = (name, bytes) => request('drive/uploads', { method: 'POST', cookie, body: { name, bytes } });
  assert.equal((await start('too-large.dat', 2 ** 30 + 1)).status, 409);
  const first = Buffer.alloc(8 * 1024 * 1024, 111);
  const tail = Buffer.from('final part');
  const initiated = await start('archive.dat', first.length + tail.length);
  assert.equal(initiated.status, 201);
  const { id, partBytes } = await initiated.json();
  assert.equal(partBytes, first.length);
  const basePath = 'drive/uploads/' + id;
  const sendPart = (number, data, account = cookie) => fetch(base + '/api/' + basePath + '/parts/' + number, {
    method: 'PUT', headers: { Origin: base, Cookie: account, 'Content-Type': 'application/octet-stream' }, body: data,
  });
  assert.equal((await sendPart(1, first, stranger)).status, 404);
  assert.equal((await sendPart(1, tail)).status, 400);
  assert.equal((await sendPart(1, first)).status, 204);
  const pending = await (await request('drive/uploads?id=' + id, { cookie })).json();
  assert.deepEqual(pending[0].parts.map(part => part.number), [1]);
  const complete = () => request(basePath + '/complete', { method: 'POST', cookie });
  assert.equal((await complete()).status, 409);
  assert.equal((await sendPart(2, tail)).status, 204);
  const result = await complete();
  assert.equal(result.status, 200);
  const file = await result.json();
  assert.deepEqual(await (await complete()).json(), file);
  const url = 'drive/files/' + file.id;
  assert.equal((await request(url, { cookie: stranger })).status, 404);
  const download = await request(url, { cookie });
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-disposition'), /^attachment/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), Buffer.concat([first, tail]));
  const abandoned = await (await start('cancel.dat', tail.length)).json();
  assert.equal((await request('drive/uploads/' + abandoned.id, { method: 'DELETE', cookie })).status, 204);
  assert.deepEqual(await (await request('drive/uploads', { cookie })).json(), []);
});

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const character of secret) {
    const index = alphabet.indexOf(character.toUpperCase());
    assert.notEqual(index, -1, 'TOTP secret is unpadded Base32');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hash = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = hash.at(-1) & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function cookieFrom(response) {
  const header = response.headers.get('set-cookie');
  assert.ok(header);
  return header.split(';')[0];
}

test('TOTP prevents password-only login, revokes other sessions, and consumes recovery codes', async () => {
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() };
  const signup = await request('auth/signup', { method: 'POST', body: credentials });
  assert.equal(signup.status, 201);
  const current = cookieFrom(signup);
  const oldLogin = await request('auth/login', { method: 'POST', body: credentials });
  assert.equal(oldLogin.status, 200);
  const oldCookie = cookieFrom(oldLogin);

  const setup = await request('auth/totp/setup', { method: 'POST', cookie: current, body: { password: credentials.password } });
  assert.ok(setup.ok);
  const { secret, uri } = await setup.json();
  assert.equal(new URL(uri).protocol, 'otpauth:');
  assert.equal(new URL(uri).searchParams.get('secret'), secret);
  const code = totp(secret);
  const enable = await request('auth/totp/enable', { method: 'POST', cookie: current, body: { code } });
  assert.ok(enable.ok);
  const { recoveryCodes } = await enable.json();
  assert.ok(recoveryCodes.length > 1);
  assert.equal(new Set(recoveryCodes).size, recoveryCodes.length);
  assert.equal((await request('account', { cookie: oldCookie })).status, 401);
  assert.equal((await (await request('account', { cookie: current })).json()).totp_enabled, true);

  const challenge = await request('auth/login', { method: 'POST', body: credentials });
  assert.equal(challenge.status, 401);
  assert.equal((await challenge.json()).code, 'SECOND_FACTOR_REQUIRED');
  assert.equal(challenge.headers.has('set-cookie'), false);
  const replayed = await request('auth/login', { method: 'POST', body: { ...credentials, code } });
  assert.equal(replayed.status, 401);
  assert.equal(replayed.headers.has('set-cookie'), false);

  function recover() {
    return request('auth/login', { method: 'POST', body: { ...credentials, code: recoveryCodes[0] } });
  }
  const attempts = await Promise.all([recover(), recover()]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 401]);
  const recoveredCookie = cookieFrom(attempts.find(response => response.ok));

  const response = await request('auth/sessions', { cookie: current });
  assert.equal(response.status, 200);
  const sessions = await response.json();
  assert.equal(sessions.length, 2);
  assert.equal(sessions.filter(session => session.current).length, 1);
  const recoveredSession = sessions.find(session => !session.current);
  const revoked = await request('auth/sessions/' + recoveredSession.id, { method: 'DELETE', cookie: current });
  assert.equal(revoked.status, 204);
  assert.equal((await request('account', { cookie: recoveredCookie })).status, 401);
  assert.equal((await request('account', { cookie: current })).status, 200);

  const disable = await request('auth/totp/disable', {
    method: 'POST', cookie: current, body: { password: credentials.password, code: recoveryCodes[1] },
  });
  assert.equal(disable.status, 204);
  assert.equal((await (await request('account', { cookie: current })).json()).totp_enabled, false);
  assert.equal((await request('auth/login', { method: 'POST', body: credentials })).status, 200);
});
