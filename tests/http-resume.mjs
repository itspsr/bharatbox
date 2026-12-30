// Real HTTP against a disposable CI Compose project, not a client simulation.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {request as httpRequest} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {test} from 'node:test';

const origin = 'http://localhost:8080';
const project = 'bharatbox-http-restart-ci';
const partBytes = 8 * 1024 * 1024;
const count = 256;
const breakAt = 230;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('2 GiB real HTTP upload recovers from a dropped request and API restart with intact bytes', {timeout: 15 * 60_000}, async () => {
  assert.equal(process.env.GITHUB_ACTIONS, 'true', 'Run only on disposable CI');
  assert.equal(process.env.COMPOSE_PROJECT_NAME, project);
  const started = performance.now();
  let cookie;
  async function api(path, method = 'GET', body, expected = 200) {
    const response = await fetch(origin+'/api/'+path, {
      method, headers:{Origin:origin, Connection:'close', ...(cookie?{Cookie:cookie}:{}),
        ...(body?{'Content-Type':Buffer.isBuffer(body)?'application/octet-stream':'application/json'}:{})},
      body: body && (Buffer.isBuffer(body)?body:JSON.stringify(body)),
      signal: AbortSignal.timeout(90_000),
    });
    assert.equal(response.status,expected,`${method} ${path}: unexpected HTTP status`);
    return response;
  }
  cookie = (await api('auth/signup','POST',{email:randomUUID()+'@example.test',password:randomUUID()},201)).headers.get('set-cookie').split(';')[0];
  const upload = await (await api('drive/uploads','POST',{name:'synthetic-http-recovery.bin',bytes:partBytes*count},201)).json();
  assert.equal(upload.partBytes,partBytes);
  const path='drive/uploads/'+upload.id;
  const expectedFile=createHash('sha256');
  const hashes=[];
  const block=Buffer.alloc(partBytes,0x42);
  function part(n) {
    block.writeUInt32BE(n,0);
    return block;
  }
  async function put(n){
    const data=part(n);
    expectedFile.update(data);
    hashes.push({number:n,sha256:sha256(data)});
    await api(path+'/parts/'+n,'PUT',data,204);
  }
  async function receipts(){
    return (await (await api('drive/uploads?id='+upload.id)).json())[0].parts;
  }
  for(let n=1;n<=breakAt;n++)await put(n);
  assert.deepEqual(await receipts(),hashes);
  // Advertise a complete part but disconnect after only 64 KiB reach the socket.
  // No completed receipt is permitted for the truncated HTTP entity.
  await new Promise((resolve,reject)=>{
    const req=httpRequest(origin+'/api/'+path+'/parts/'+(breakAt+1),{
      method:'PUT',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/octet-stream','Content-Length':partBytes,Connection:'close'},
    });
    req.once('response',res=>{res.resume();reject(new Error('Incomplete request unexpectedly received a response'));});
    req.once('error',error=>error.code==='ECONNRESET'?resolve():reject(error));
    req.setTimeout(15000,()=>req.destroy(new Error('Fault injection timed out')));
    req.write(part(breakAt+1).subarray(0,65536),()=>req.destroy());
  });
  execFileSync('docker',['compose','-p',project,'restart','api'],{stdio:'pipe',timeout:120_000});
  let healthy=false;
  for(let i=0;i<90;i++){
    try{const response=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(2000),headers:{Connection:'close'}});
      healthy=response.ok;await response.arrayBuffer();if(healthy)break;}
    catch{/* API is restarting. */}
    await delay(1000);
  }
  assert.ok(healthy,'API did not recover after restart');
  assert.deepEqual(await receipts(),hashes,'restart must preserve exactly the acknowledged 230 parts');
  for(let n=breakAt+1;n<=count;n++)await put(n);
  assert.deepEqual(await receipts(),hashes);
  const file=await (await api(path+'/complete','POST')).json();
  assert.deepEqual(await (await api(path+'/complete','POST')).json(),file,'completion must be idempotent');
  const downloaded=await api('drive/files/'+file.id);
  const recovered=createHash('sha256');let bytes=0;
  for await(const chunk of downloaded.body){bytes+=chunk.length;recovered.update(chunk);}
  assert.equal(bytes,partBytes*count);
  assert.equal(recovered.digest('hex'),expectedFile.digest('hex'));
  console.log(JSON.stringify({mode:'synthetic data over real HTTP and real Compose restart',bytes,parts:count,interruptedAfter:breakAt,elapsedSeconds:Math.round((performance.now()-started)/1000)}));
});
