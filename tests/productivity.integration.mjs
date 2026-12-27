import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { setTimeout } from 'node:timers/promises';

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

test('Notes isolate owners, preserve formatting, search literal text, and detect stale writes', async () => {
  const owner = await signup();
  const stranger = await signup();
  const id = randomUUID();
  const endpoint = 'notes/' + id;
  const note = {
    title: 'Trip % planner',
    blocks: [
      { text: 'नमस्ते', type: 'paragraph', bold: true, italic: true },
      { text: 'Book train', type: 'check', checked: true },
    ],
    tags: ['travel'],
    pinned: true,
    revision: 0,
  };
  const save = (body, status = 200) => api(endpoint, { method: 'PUT', cookie: owner, body, status });
  const created = await (await save(note)).json();
  assert.equal(created.id, id);
  assert.equal(created.revision, 1);
  assert.equal(created.title, note.title);
  assert.equal(created.pinned, true);
  assert.deepEqual(created.tags, note.tags);
  assert.equal(created.blocks[0].bold, true);
  assert.equal(created.blocks[0].italic, true);
  assert.equal(created.blocks[1].checked, true);
  assert.equal((await (await save(note)).json()).revision, created.revision);

  const changed = await (await save({ ...note, title: 'Updated % trip plan', revision: created.revision })).json();
  assert.equal(changed.revision, 2);
  const stale = await (await save({ ...note, title: 'Stale edit', revision: created.revision }, 409)).json();
  assert.equal(stale.code, 'NOTE_CONFLICT');
  assert.equal(stale.current.title, changed.title);
  assert.equal(stale.current.revision, changed.revision);

  const ownerMatches = async query => (await api('notes?q=' + encodeURIComponent(query), { cookie: owner })).json();
  assert.deepEqual((await ownerMatches('%')).map(item => item.id), [id]);
  assert.deepEqual((await ownerMatches('BOOK TRAIN')).map(item => item.id), [id]);
  assert.deepEqual((await ownerMatches('travel')).map(item => item.id), [id]);
  assert.deepEqual(await ownerMatches('missing'), []);
  assert.deepEqual(await (await api('notes', { cookie: stranger })).json(), []);
  await api(endpoint, { cookie: stranger, status: 404 });
  await api(endpoint, { method: 'PUT', cookie: stranger, body: { ...note, revision: changed.revision }, status: 404 });
  await api(endpoint + '?revision=' + changed.revision, { method: 'DELETE', cookie: stranger, status: 404 });

  await api(endpoint + '?revision=' + created.revision, { method: 'DELETE', cookie: owner, status: 409 });
  await api(endpoint + '?revision=' + changed.revision, { method: 'DELETE', cookie: owner, status: 204 });
  await api(endpoint + '?revision=' + changed.revision, { method: 'DELETE', cookie: owner, status: 204 });
  assert.deepEqual(await (await api('notes', { cookie: owner })).json(), []);
  await api(endpoint+'/restore',{method:'POST',cookie:stranger,body:{...note,revision:changed.revision+1},status:404});
  const restored=await (await api(endpoint+'/restore',{method:'POST',cookie:owner,body:{...note,revision:changed.revision+1},status:201})).json();
  assert.equal(restored.id,id);assert.equal(restored.title,note.title);
  await api(endpoint+'/restore',{method:'POST',cookie:owner,body:{...note,revision:changed.revision+1},status:409});
});

test('Reminders deliver one inbox occurrence per due time and advance recurring reminders', async () => {
  const owner = await signup();
  const stranger = await signup();
  const dueAt = new Date(Date.now() - 1_000).toISOString();
  const create = (title, repeat, status = 201) => api('reminders', {
    method: 'POST', cookie: owner, body: { title, repeat, dueAt }, status,
  });
  await create('Unsupported repeat', 'monthly', 400);
  const once = await (await create('One-time appointment', 'none')).json();
  const recurring = await (await create('Daily task', 'daily')).json();
  assert.equal(once.dueAt, dueAt);
  assert.equal(recurring.repeat, 'daily');
  assert.deepEqual(await (await api('reminders', { cookie: stranger })).json(), []);
  await api('reminders/' + once.id, { method: 'PATCH', body: { completed: true }, cookie: stranger, status: 404 });

  const occurrences = () => api('reminders/occurrences', { cookie: owner }).then(response => response.json());
  const deadline = Date.now() + 25_000;
  let delivered;
  while (Date.now() < deadline) {
    delivered = await occurrences();
    if (delivered.length >= 2) break;
    await setTimeout(250);
  }
  assert.deepEqual(delivered.map(item => item.reminderId).sort(), [once.id, recurring.id].sort());
  assert.ok(delivered.every(item => item.dueAt === dueAt && item.readAt === null));
  const all = await (await api('reminders', { cookie: owner })).json();
  const next = all.find(item => item.id === recurring.id);
  assert.equal(Date.parse(next.dueAt), Date.parse(dueAt) + 86_400_000);
  assert.ok(Date.parse(next.dueAt) > Date.now());
  assert.deepEqual(await (await api('reminders/occurrences', { cookie: stranger })).json(), []);
  assert.equal((await occurrences()).length, 2);

  const notice = delivered.find(item => item.reminderId === once.id);
  const read = 'reminders/occurrences/' + notice.id + '/read';
  await api(read, { method: 'PATCH', cookie: stranger, status: 404 });
  await api(read, { method: 'PATCH', cookie: owner, status: 204 });
  assert.ok((await occurrences()).find(item => item.id === notice.id).readAt);
  const complete = await api('reminders/' + once.id, { method: 'PATCH', cookie: owner, body: { completed: true } });
  assert.ok((await complete.json()).completedAt);
  const reopen = await api('reminders/' + once.id, { method: 'PATCH', cookie: owner, body: { completed: false } });
  const reopened=await reopen.json();
  assert.equal(reopened.completedAt, null);
  await api('reminders/' + once.id, {method:'PATCH',cookie:owner,body:{title:'stale',revision:reopened.revision-1},status:409});
  await api('reminders/' + once.id+'?revision='+reopened.revision, { method: 'DELETE', cookie: owner, status: 204 });
  assert.ok((await (await api('reminders', { cookie: owner })).json()).every(item => item.id !== once.id));
  assert.ok((await occurrences()).every(item=>item.reminderId!==once.id));
  await api('reminders/'+once.id+'/restore',{method:'POST',cookie:stranger,body:{revision:reopened.revision+1},status:404});
  const recovered=await (await api('reminders/'+once.id+'/restore',{method:'POST',cookie:owner,body:{revision:reopened.revision+1},status:201})).json();
  assert.equal(recovered.id,once.id);
  assert.ok((await occurrences()).find(item=>item.id===notice.id).readAt);
  await api('reminders/'+once.id+'/restore',{method:'POST',cookie:owner,body:{revision:reopened.revision+1},status:409});
});
