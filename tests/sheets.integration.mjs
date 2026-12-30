import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function api(path, { method = 'GET', body, cookie, status = 200 } = {}) {
  const headers = { Origin: base };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
  assert.equal(response.status, status, `${method} /api/${path} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

async function signup() {
  const response = await api('auth/signup', {
    method: 'POST',
    body: { email: randomUUID() + '@example.test', password: randomUUID() },
    status: 201,
  });
  return response.headers.get('set-cookie').split(';')[0];
}

test('Sheets preserve multiple worksheets and formulas, isolate owners and reject stale changes', async () => {
  const cookie = await signup();
  const other = await signup();
  const id = randomUUID();
  const path = 'sheets/' + id;
  const snapshot = {
    id, name: 'बजट', sheetOrder: ['income', 'net'],
    sheets: {
      income: { id: 'income', name: 'Income', cellData: { 0: { 0: { v: 5000 } } } },
      net: { id: 'net', name: 'Net', cellData: { 0: { 0: { f: '=Income!A1-100' } } } },
    },
  };
  const body = { title: snapshot.name, revision: 0, snapshot };
  const save = (changes, status = 200) => api(path, { cookie, method: 'PUT', body: { ...body, ...changes }, status });
  await api(path, { status: 401 });
  await save({ title: ' ' }, 400);
  await save({ snapshot: { ...snapshot, sheetOrder: ['net', 'net'] } }, 400);
  await save({ snapshot: { ...snapshot, custom: { constructor: {} } } }, 400);
  const created = await (await save({})).json();
  await api('auth/activity', { status: 401 });
  const history = await (await api('auth/activity', { cookie })).json();
  assert.equal(history[0].category, 'workbooks');
  assert.equal(history[0].operation, 'INSERT');
  assert.deepEqual(Object.keys(history[0]).sort(), ['category', 'operation', 'recordedAt', 'sequence']);
  const isolated = await (await api('auth/activity', { cookie: other })).json();
  assert.equal(isolated.some(row => row.category === 'workbooks'), false);
  assert.equal(created.id, id);
  assert.equal(created.revision, 1);
  assert.deepEqual(created.snapshot, snapshot);
  assert.deepEqual(await (await api(path, { cookie })).json(), created);
  assert.deepEqual(await (await api('sheets', { cookie })).json(),
    [{ id, title: body.title, revision: 1, updatedAt: created.updatedAt }]);
  assert.deepEqual(await (await api('sheets', { cookie: other })).json(), []);
  await api(path, { cookie: other, status: 404 });
  await api(path, { cookie: other, method: 'PUT', body: { ...body, revision: 1 }, status: 404 });
  await api(path + '?revision=1', { cookie: other, method: 'DELETE', status: 404 });
  await save({}, 409);
  const large = { ...snapshot, custom: { description: 'A'.repeat(120000) } };
  const updated = await (await save({ revision: 1, title: 'Budget', snapshot: large })).json();
  assert.equal(updated.revision, 2);
  assert.deepEqual(updated.snapshot, large);
  assert.equal((await (await save({ revision: 1 }, 409)).json()).code, 'SHEET_CONFLICT');
  await api(path + '?revision=1', { cookie, method: 'DELETE', status: 409 });
  await api(path + '?revision=2', { cookie, method: 'DELETE', status: 204 });
  await api(path, { cookie, status: 404 });
  await api(path+'/restore',{method:'POST',cookie:other,body:{revision:3},status:404});
  const restored=await (await api(path+'/restore',{method:'POST',cookie,body:{revision:3},status:201})).json();
  assert.equal(restored.id,id);assert.deepEqual(restored.snapshot,large);
  const renamed=await (await api(path+'/title',{method:'PATCH',cookie,body:{title:'Metadata only',revision:4}})).json();
  assert.equal(renamed.revision,5);
  assert.deepEqual((await (await api(path,{cookie})).json()).snapshot,large);
  await api(path+'/title',{method:'PATCH',cookie,body:{title:'Stale',revision:4},status:409});
});
