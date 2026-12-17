import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const folder = randomUUID(), id = randomUUID();
async function fixture(t, env = {}) {
  const token = randomBytes(32).toString('base64url');
  const dir = await mkdtemp(join(tmpdir(),'bb-mcp-'));
  const file = join(dir,'session');
  const calls = [];
  const http = createServer(async (req,res) => {
    assert.equal(req.headers.cookie,'bharatbox_session=' + token);
    assert.equal(req.headers.origin,origin);
    const url = new URL(req.url,origin);
    calls.push(req.method + ' ' + url.pathname);
    if (url.searchParams.get('q') === 'expired') return res.writeHead(401).end(token);
    if (url.searchParams.get('q') === 'redirect') return res.writeHead(302,{ location:'/api/account' }).end();
    const item = { id, title:'हिन्दी', name:'photo.jpg', parent_id:folder, latitude:11,
      blocks:[{text:'private note'}], secret:token };
    const routes = {
      '/api/account':{used_bytes:'42',quota_bytes:'500',email:token},
      '/api/drive/search':{ items:[item,{name:'locked.bbvault',parent_id:folder},{name:'other'}],nextCursor:null },
      '/api/notes':[item], ['/api/notes/'+id]:item,
      '/api/photos':[item], '/api/reminders':[item], '/api/sheets':[item]
    };
    if (req.method === 'POST') {
      assert.equal(url.pathname,'/api/reminders');
      let body = '';
      for await (const data of req) body += data;
      assert.equal(JSON.parse(body).title,'Submit');
      return res.end(body);
    }
    res.end(JSON.stringify(routes[url.pathname]));
  });
  http.listen(0,'127.0.0.1');
  await once(http,'listening');
  const origin = 'http://127.0.0.1:' + http.address().port;
  await writeFile(file,JSON.stringify({origin,token}),{mode:0o600});
  const client = new Client({name:'test',version:'1'});
  const transport = new StdioClientTransport({command:process.execPath,args:['server.js'],
    env:{BHARATBOX_SESSION_FILE:file,...env},stderr:'pipe'});
  let logs = '';
  transport.stderr.on('data',b => {logs += b;});
  t.after(async () => {
    await client.close();
    http.close();
    await rm(dir,{recursive:true});
    assert.ok(!logs.includes(token));
    assert.ok(!logs.includes('private note'));
  });
  await client.connect(transport);
  const call = async (name,args={}) => {
    const result = await client.callTool({name,arguments:args});
    assert.ok(!JSON.stringify(result).includes(token));
    return result;
  };
  const read = async (...args) => {
    const r = await call(...args);
    assert.ok(!r.isError,r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  return {tools:(await client.listTools()).tools,call,read,calls};
}

test('six read-only tools, projected fields and no vault names', async t => {
  const {tools,read} = await fixture(t);
  assert.equal(tools.length,6);
  assert.ok(tools.every(x => x.annotations.readOnlyHint));
  assert.deepEqual(await read('storage_usage'),{used_bytes:'42',quota_bytes:'500'});
  assert.deepEqual((await read('search_drive',{query:'a&b'})).items.map(x=>x.name),['photo.jpg','other']);
  assert.deepEqual(await read('search_notes',{query:'हिन्दी'}),[{id,title:'हिन्दी'}]);
  assert.deepEqual(await read('list_photos'),[{id,name:'photo.jpg'}]);
  for (const name of ['list_reminders','list_sheets']) assert.deepEqual(await read(name),[{id,title:'हिन्दी'}]);
});

test('folder mode overrides both opt-ins and removes unrelated items',async t => {
  const {tools,read} = await fixture(t,{BHARATBOX_FOLDER_ID:folder,BHARATBOX_NOTE_TEXT:'1',BHARATBOX_CREATE_REMINDERS:'1'});
  assert.deepEqual(tools.map(x=>x.name),['search_drive']);
  assert.deepEqual((await read('search_drive',{query:'photo'})).items,[{id,name:'photo.jpg'}]);
});

test('invalid arguments, redirects and expired sessions fail closed',async t => {
  const {call,calls} = await fixture(t);
  for (const args of [{query:' '},{query:'x',limit:26},{query:'x',url:'https://example.org'}])
    assert.ok((await call('search_drive',args)).isError);
  assert.equal(calls.length,0);
  for (const query of ['expired','redirect']) assert.ok((await call('search_notes',{query})).isError);
  assert.deepEqual(calls,['GET /api/notes','GET /api/notes']);
});

test('explicit note and reminder permissions',async t => {
  const {read,call,calls} = await fixture(t,{BHARATBOX_NOTE_TEXT:'1',BHARATBOX_CREATE_REMINDERS:'1'});
  assert.equal((await read('read_note',{id})).text,'private note');
  assert.ok((await call('create_reminder',{title:'Submit',dueAt:'tomorrow'})).isError);
  assert.equal((await read('create_reminder',{title:'Submit',dueAt:'2030-01-01T10:00:00Z'})).title,'Submit');
  assert.equal(calls.at(-1),'POST /api/reminders');
});
