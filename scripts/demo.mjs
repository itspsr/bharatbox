import { randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { totp } from '../tests/totp.mjs';

const verifyOnly = process.argv[2] === '--verify';
const local = process.env.BHARATBOX_LOCAL_DEMO === '1';
if (!local && !verifyOnly) throw Error('Start the dedicated demo stack first.');
if (!verifyOnly && !process.stdout.isTTY) throw Error('Use an interactive terminal for demo credentials.');
const origin = local ? (process.env.DEMO_ORIGIN ?? 'http://localhost:8181') : 'http://localhost:8080';
if (local && origin !== 'http://localhost:8181' && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) throw Error('Use a bare HTTPS demo origin without a trailing slash.');
let cookie;
async function call(path, method, body, expected) {
  const headers = { Origin: origin, Connection: 'close' };
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const response = await fetch('http://127.0.0.1:8080/api/' + path, {
    method, headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (response.status !== expected) throw Error(path + ' returned HTTP ' + response.status);
  if (method === 'DELETE') cookie = undefined;
  else if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
  return expected === 204 ? null : response.json();
}
const email = 'demo-' + randomBytes(6).toString('hex') + '@example.test';
const password = randomBytes(18).toString('base64url');
const credentials = { email, password };
const nextWindow = () => wait(30500 - Date.now() % 30000);
await call('auth/signup', 'POST', credentials, 201);
const { secret } = await call('auth/totp/setup', 'POST', { password }, 200);
await call('auth/totp/enable', 'POST', { code: totp(secret) }, 200);
await call('auth/session', 'DELETE', undefined, 204);
const challenge = await call('auth/login', 'POST', credentials, 401);
if (challenge.code !== 'SECOND_FACTOR_REQUIRED' || cookie) throw Error('Missing 2FA challenge');
console.log('2FA required. Waiting for a fresh 30-second code to verify sign-in…');
await nextWindow();
const code = totp(secret);
await call('auth/login', 'POST', { ...credentials, code }, 200);
const account = await call('account', 'GET', undefined, 200);
if (!account.totp_enabled || account.is_admin || account.email !== email) throw Error('Unexpected demo account');
await call('auth/session', 'DELETE', undefined, 204);
await call('auth/login', 'POST', { ...credentials, code }, 401);
console.log('PASS demo sign-in, authenticated account, logout and code replay rejection.');
if (!verifyOnly) {
  console.log('Test data only. Open a private browser window at', origin);
  console.log('Email:', email, '\nPassword:', password);
  console.log('Sign in, then use the next code below. Press Ctrl+C to stop displaying codes.');
  const end = Date.now() + 15 * 60 * 1000;
  while (Date.now() < end) {
    await nextWindow();
    if (Date.now() >= end) break;
    process.stdout.write('\\rCurrent single-use code: ' + totp(secret) + '    ');
  }
  console.log('\nCode display ended. Sign out and stop the demo server separately.');
}
