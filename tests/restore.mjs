import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { totp } from './totp.mjs';

test('cold backup and restore to a fresh project preserves TOTP and file bytes', async () => {
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run only on disposable Actions runners');
  const origin = 'http://localhost:8080';
  let cookie;
  async function request(route, data, method = 'POST') {
    const headers = { Origin: origin, Connection: 'close' };
    if (cookie) headers.Cookie = cookie;
    if (data) headers['Content-Type'] = Buffer.isBuffer(data) ? 'application/octet-stream' : 'application/json';
    const response = await fetch(origin + '/api/' + route, {
      method, headers, body: Buffer.isBuffer(data) ? data : JSON.stringify(data),
    });
    assert.ok(response.ok, route + ' returned ' + response.status);
    return response;
  }
  const credentials = { email: randomUUID() + '@example.test', password: randomUUID() };
  cookie = (await request('auth/signup', credentials)).headers.get('set-cookie').split(';')[0];
  const { secret } = await (await request('auth/totp/setup', { password: credentials.password })).json();
  const enrollment = Date.now();
  await request('auth/totp/enable', { code: totp(secret, enrollment) });
  const content = randomBytes(1024);
  const upload = await (await request('drive/uploads', { name: 'restore.bin', bytes: content.length })).json();
  await request('drive/uploads/' + upload.id + '/parts/1', content, 'PUT');
  const file = await (await request('drive/uploads/' + upload.id + '/complete')).json();

  const dir = mkdtempSync(tmpdir() + '/bharatbox-');
  const key = dir + '/key';
  writeFileSync(key, randomBytes(32).toString('hex'), { mode: 0o600 });
  const project = 'restore-' + randomUUID();
  const snapshot = (action, env) => execFileSync('bash', ['scripts/snapshot.sh', action, dir + '/snapshot.gpg', key],
    { stdio: 'inherit', env });
  const compose = (...args) => execFileSync('docker', ['compose', ...args], { encoding: 'utf8' });
  const source = JSON.parse(compose('config', '--format', 'json')).name;
  if (process.env.HISTORICAL_VERSION) {
    const upgrade = (...args) => execFileSync('python', [
      'scripts/migrate_volumes.py', source, project, process.env.HISTORICAL_VERSION,
      dir + '/snapshot.gpg', key, ...args,
    ], { encoding: 'utf8' }).trim();
    assert.equal(upgrade('--dry-run'), 'ready for cold copy');
    assert.equal(upgrade(), 'upgraded');
    assert.equal(upgrade(), 'already upgraded');
  } else {
    const services = Object.fromEntries(['api', 'worker', 'media', 'web', 'storage'].map(name =>
      [name, { image: source + '-' + name }]));
    writeFileSync(dir + '/images.json', JSON.stringify({ services }));
    compose('stop');
    snapshot('backup', process.env);
    const target = { ...process.env, COMPOSE_PROJECT_NAME: project };
    snapshot('restore', target);
    assert.throws(() => snapshot('restore', target), 'Reject writing over existing volumes');
    compose('-p', project, '-f', 'compose.yaml', '-f', dir + '/images.json', 'up', '--no-build', '--wait');
  }
  cookie = undefined;
  const login = await request('auth/login', { ...credentials, code: totp(secret, Math.max(Date.now(), enrollment + 30000)) });
  cookie = login.headers.get('set-cookie').split(';')[0];
  const download = await request('drive/files/' + file.id, undefined, 'GET');
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), content);
});
