// Run only on the isolated recovery CI stack. Kill the real media worker and
// wait for the durable leased job to retry; never shorten the database lease in tests.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {test} from 'node:test';

const project='bharatbox-http-restart-ci';
const origin='http://localhost:8080';
const compose=(...args)=>execFileSync('docker',['compose','-p',project,...args],{stdio:'pipe',timeout:90_000});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

test('an interrupted leased FFmpeg job retries after a real worker kill and leaves original bytes intact',{timeout:10*60_000},async()=>{
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert.equal(process.env.COMPOSE_PROJECT_NAME,project);
  let cookie;
  async function api(path,method='GET',body,status=200){
    const response=await fetch(origin+'/api/'+path,{method,headers:{Origin:origin,Connection:'close',
      ...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':Buffer.isBuffer(body)?'application/octet-stream':'application/json'}:{})},
      body:body&&(Buffer.isBuffer(body)?body:JSON.stringify(body)),signal:AbortSignal.timeout(60_000)});
    assert.equal(response.status,status,`${method} ${path}`);
    return response;
  }
  const dir=await mkdtemp(join(tmpdir(),'bb-ci-media-'));
  try{
    const path=join(dir,'synthetic.mkv');
    // A substantial clip makes reaching the actual transcoder observable on a CI CPU.
    execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=1920x1080:r=24',
      '-f','lavfi','-i','anullsrc','-t','45','-threads','1','-c:v','libx264','-preset','ultrafast','-crf','31','-c:a','aac',path],{timeout:120_000});
    const source=await readFile(path);
    cookie=(await api('auth/signup','POST',{email:randomUUID()+'@example.test',password:randomUUID()},201)).headers.get('set-cookie').split(';')[0];
    const session=await (await api('drive/uploads','POST',{name:'synthetic-worker-restart.mkv',bytes:source.length},201)).json();
    for(let offset=0,n=1;offset<source.length;n++,offset+=session.partBytes)
      await api('drive/uploads/'+session.id+'/parts/'+n,'PUT',source.subarray(offset,offset+session.partBytes),204);
    const file=await (await api('drive/uploads/'+session.id+'/complete','POST')).json();
    const prefix='videos/'+file.id+'/';
    let encoding=false;
    for(let n=0;n<180;n++){
      const state=await (await api(prefix+'job')).json();
      assert.notEqual(state.status,'failed','worker failed before interruption');
      assert.notEqual(state.status,'ready','fixture completed before we could interrupt the actual encoder');
      if(state.status==='running'&&state.progress>0&&state.progress<90){encoding=true;break;}
      await delay(250);
    }
    assert.ok(encoding,'did not observe active encoding');
    const started=performance.now();
    compose('kill','-s','SIGKILL','media');
    compose('up','-d','--no-build','media');
    let ready;
    for(let n=0;n<240;n++){
      const state=await (await api(prefix+'job')).json();
      assert.notEqual(state.status,'failed','retry failed');
      if(state.status==='ready'){ready=state;break;}
      await delay(1000);
    }
    assert.ok(ready,'video did not recover');
    assert.equal(ready.progress,100);
    assert.equal(ready.width,1920);
    const preview=await api(prefix+'preview');
    assert.equal(preview.headers.get('content-type'),'video/mp4');
    assert.ok((await preview.arrayBuffer()).byteLength>0);
    const poster=await api(prefix+'poster');
    assert.equal(poster.headers.get('content-type'),'image/webp');
    assert.ok((await poster.arrayBuffer()).byteLength>0);
    assert.equal(hash(Buffer.from(await (await api('drive/files/'+file.id)).arrayBuffer())),hash(source));
    // Claim counter must confirm this was a retry, not merely the first worker finishing.
    assert.match(session.id,/^[a-f0-9-]{36}$/);
    const attempts=compose('exec','-T','db','psql','-X','-At','-U','bharatbox','-d','bharatbox',
      '-c',`SELECT attempts FROM media_jobs WHERE object_key='${session.id}'`).toString().trim();
    assert.equal(attempts,'2');
    console.log(JSON.stringify({mode:'synthetic 1080p media, real worker restart',sourceBytes:source.length,attempts:Number(attempts),recoverySeconds:Math.round((performance.now()-started)/1000)}));
  }finally{
    await rm(dir,{recursive:true,force:true});
  }
});
