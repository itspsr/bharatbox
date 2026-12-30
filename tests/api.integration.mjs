import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { totp } from './totp.mjs';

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

function operator(action, email) {
  if (process.env.DATABASE_URL) {
    execFileSync(process.execPath, ['dist/admin-cli.js', action, email]);
    return;
  }
  execFileSync('docker', ['compose', 'exec', '-T', 'api', 'bharatbox-api', 'node', 'dist/admin-cli.js', action, email]);
}

test('quota administration requires explicit operator access and honours reserved storage', async () => {
  async function signup() {
    const email = randomUUID() + '@example.test';
    const response = await request('auth/signup', { method: 'POST', body: { email, password: randomUUID() } });
    assert.equal(response.status, 201);
    return { email, cookie: cookieFrom(response) };
  }
  const admin = await signup();
  const user = await signup();
  const userAccount = await (await request('account', { cookie: user.cookie })).json();
  const endpoint = 'admin/users/' + userAccount.id + '/quota';
  const update = (quotaBytes, cookie = admin.cookie) => request(endpoint, { method: 'PATCH', cookie, body: { quotaBytes } });
  assert.equal((await request('admin/users', { cookie: admin.cookie })).status, 403);
  assert.equal((await update(100)).status, 403);
  operator('grant', admin.email);

  const result = await request('admin/users', { cookie: admin.cookie });
  assert.equal(result.status, 200);
  const { users } = await result.json();
  assert.ok(users.some(account => account.id === userAccount.id && account.email === user.email));
  assert.ok(users.every(account => !('password_hash' in account)));
  assert.equal((await update(-1)).status, 400);
  assert.equal((await update('1000')).status, 200);
  const accountAfter = await (await request('account', { cookie: user.cookie })).json();
  assert.equal(accountAfter.quota_bytes, '1000');

  const initiate = (name, bytes) => request('drive/uploads', { method: 'POST', cookie: user.cookie, body: { name, bytes } });
  assert.equal((await initiate('oversize.dat', 1001)).status, 409);
  const reservation = await initiate('reservation.dat', 900);
  assert.equal(reservation.status, 201);
  assert.equal((await update(899)).status, 409);
  const { id } = await reservation.json();
  assert.equal((await request('drive/uploads/' + id, { method: 'DELETE', cookie: user.cookie })).status, 204);
  assert.equal((await update(899)).status, 200);
  const policy={days:30,count:100,prune:{days:365,count:100}};
  const configure=await request('admin/retention',{method:'PUT',cookie:admin.cookie,body:policy});
  assert.equal(configure.status,200);
  assert.deepEqual(await configure.json(),policy);
  assert.equal((await request('admin/archive/confirm',{method:'POST',cookie:user.cookie,body:{sequences:['1']}})).status,403);
  assert.equal((await request('admin/archive/confirm',{method:'POST',cookie:admin.cookie,body:{sequences:['bad']}})).status,400);
  assert.equal((await request('admin/retention',{method:'PUT',cookie:admin.cookie,body:{disabled:true}})).status,200);
  const healthPolicy={freePercent:15,backupDays:3,queueMinutes:30,smartTemperature:50};
  assert.equal((await request('admin/health-policy',{cookie:user.cookie})).status,403);
  assert.equal((await request('admin/health-policy',{method:'PUT',cookie:user.cookie,body:healthPolicy})).status,403);
  assert.equal((await request('admin/health-policy',{method:'PUT',cookie:admin.cookie,body:{...healthPolicy,queueMinutes:0}})).status,400);
  const policySaved=await request('admin/health-policy',{method:'PUT',cookie:admin.cookie,body:healthPolicy});
  assert.equal(policySaved.status,200);
  assert.deepEqual(await policySaved.json(),healthPolicy);
  const health=await request('admin/health',{cookie:admin.cookie});
  assert.equal(health.status,200);
  assert.deepEqual((await health.json()).policy,healthPolicy);
  const hostCli=(args,receipt=null)=>{
    const command=process.env.DATABASE_URL?[process.execPath,['dist/host-operations-cli.js',...args]]:
      ['docker',['compose','exec','-T','api','bharatbox-api','node','dist/host-operations-cli.js',...args]];
    return JSON.parse(execFileSync(command[0],command[1],{encoding:'utf8',input:JSON.stringify(receipt)}));
  };
  const host=(method='GET',body,cookie=admin.cookie)=>request('admin/host-operations',{method,body,cookie});
  assert.equal((await host('GET',undefined,user.cookie)).status,403);
  assert.equal((await host('POST',{action:'backup'},user.cookie)).status,403);
  assert.equal((await host('POST',{action:'backup'})).status,409);
  assert.equal(hostCli(['claim','1','1','1','0']).job,null);
  assert.equal((await host('POST',{action:'test-alerts'})).status,409);
  const preferences={enabled:true,destination:'usb',hour:2,keepAll:true};
  const savePrefs=(body,cookie=admin.cookie)=>request('admin/backup-schedule',{method:'PUT',cookie,body});
  assert.equal((await savePrefs(preferences,user.cookie)).status,403);
  assert.equal((await savePrefs({...preferences,destination:'../usb'})).status,400);
  assert.equal((await savePrefs(preferences)).status,409);
  hostCli(['claim','1','1','1','1','default,usb']);
  assert.equal((await savePrefs(preferences)).status,200);
  const configured=hostCli(['claim','1','1','1','1','default,usb']);
  assert.equal(configured.destination,'usb');assert.equal(configured.hour,2);assert.equal(configured.keepAll,true);
  assert.equal((await savePrefs({...preferences,destination:'default',hour:null,keepAll:false})).status,200);
  hostCli(['claim','1','1','1','1']);
  assert.equal((await request('admin/backup-schedule',{method:'PUT',cookie:admin.cookie,body:{enabled:true}})).status,200);
  const snapshot='a'.repeat(64);
  for(const action of ['backup','check','snapshots','recover','update','test-alerts']){
    const payload={action,...(action==='recover'?{snapshot,confirm:true}:action==='update'?{confirm:true}:{})};
    const queued=await host('POST',payload);
    assert.equal(queued.status,201);const job=await queued.json();
    assert.equal((await host('POST',{action:'backup'})).status,409);
    const claimed=hostCli(['claim','1','1','1','1']);
    assert.equal(claimed.job.id,job.id);assert.equal(claimed.job.action,action);assert.equal(claimed.scheduled,true);
    assert.equal(hostCli(['claim','1','1','1','1']).job,null);
    const receipt=action==='snapshots'?[{id:snapshot,time:'2026-01-01T00:00:00Z'}]:null;
    const status=action==='update'?'rolled_back':'success';
    hostCli(['finish',job.id,status],receipt);
    const finished=(await (await host()).json()).operations.find(row=>row.id===job.id);
    assert.equal(finished.status,status);
    if(receipt)assert.equal(finished.result[0].id,snapshot);
  }
  assert.equal((await host('POST',{action:'update'})).status,400);
  assert.equal((await host('POST',{action:'recover',snapshot:'../path',confirm:true})).status,400);
  assert.equal((await request('admin/backup-schedule',{method:'PUT',cookie:admin.cookie,body:{enabled:false}})).status,200);
  hostCli(['claim','0','0','0','0']);
  assert.equal((await host('POST',{action:'backup'})).status,409);
  operator('revoke', admin.email);
  assert.equal((await update(1000)).status, 403);
});
