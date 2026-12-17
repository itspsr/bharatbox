// CI only: create a disposable account on the local test stack.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const origin = 'http://localhost:8080';
const response = await fetch(origin + '/api/auth/signup', {
  method:'POST', redirect:'error', headers:{origin,'content-type':'application/json'},
  body:JSON.stringify({email:randomUUID()+'@example.test',password:randomBytes(24).toString('hex')})
});
assert.equal(response.status,201);
const token = /bharatbox_session=([\w-]{43})/.exec(response.headers.get('set-cookie'))?.[1];
assert.ok(token);
const dir = await mkdtemp(join(tmpdir(),'mcp-smoke-'));
const client = new Client({name:'smoke',version:'1'});
try {
  const file = join(dir,'session');
  await writeFile(file,JSON.stringify({origin,token}),{mode:0o600});
  await client.connect(new StdioClientTransport({command:'docker',args:[
    'run','--rm','-i','--network=host','--user',String(process.getuid()),
    '-v',file+':/run/secrets/bharatbox:ro','bharatbox-mcp:ci'
  ]}));
  const result = await client.callTool({name:'storage_usage',arguments:{}});
  assert.ok(!result.isError);
  assert.equal(Number(JSON.parse(result.content[0].text).used_bytes),0);
  console.log('MCP Docker → Compose account check passed');
} finally {
  await client.close();
  await rm(dir,{recursive:true});
}
