import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import sharp from 'sharp';

export async function videoCheck(request,cookie,base){
  const dir=mkdtempSync(join(tmpdir(),'bb-test-video-'));
  const path=join(dir,'source.mkv');
  let clip;
  try{
    execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=1920x1080:r=12',
      '-f','lavfi','-i','anullsrc','-t','1','-threads','1','-c:v','libx264','-preset','ultrafast','-c:a','aac',path]);
    clip=readFileSync(path);
  }finally{rmSync(dir,{recursive:true,force:true});}
  async function upload(name,body){
    const start=await request('drive/uploads','POST',{name,bytes:body.length});
    assert.equal(start.status,201);
    const path='drive/uploads/'+(await start.json()).id;
    const response=await fetch(base+'/api/'+path+'/parts/1',{method:'PUT',headers:{Origin:base,Cookie:cookie,'Content-Type':'application/octet-stream'},body});
    assert.equal(response.status,204);
    const complete=await request(path+'/complete','POST');
    assert.equal(complete.status,200);
    return (await complete.json()).id;
  }
  assert.equal((await request('videos/space-saver','PUT',{enabled:true})).status,204);
  const start=performance.now();
  const file=await upload('synthetic.mkv',clip);
  const elapsedMs=Math.round(performance.now()-start);
  const prefix='videos/'+file+'/';
  assert.equal((await fetch(base+'/api/'+prefix+'preview')).status,401);
  let result;
  for(let attempt=0;attempt<60;attempt++){
    result=await (await request(prefix+'job')).json();
    if(result.status==='ready'||result.status==='failed')break;
    await delay(1000);
  }
  assert.equal(result.status,'ready');
  assert.equal(result.progress,100);
  assert.equal(result.width,1920);
  assert.equal(result.space_saver,true);
  assert.equal((await sharp(Buffer.from(await (await request(prefix+'poster')).arrayBuffer())).metadata()).format,'webp');
  const preview=await request(prefix+'preview');
  assert.equal(preview.headers.get('content-type'),'video/mp4');
  const previewBytes=(await preview.arrayBuffer()).byteLength;
  assert.ok(previewBytes>0);
  assert.deepEqual(Buffer.from(await (await request('drive/files/'+file)).arrayBuffer()),clip);
  console.log({uploadMs:elapsedMs,totalMs:Math.round(performance.now()-start),previewBytes,originalBytes:clip.length});
  assert.equal((await request('drive/items/'+file+'/trash','POST')).status,204);
  assert.equal((await request(prefix+'preview')).status,404);
  const bad='videos/'+await upload('broken.mp4',Buffer.from('invalid video'))+'/job';
  assert.equal((await request(bad,'DELETE')).status,204);
  assert.equal((await (await request(bad)).json()).status,'unavailable');
}
