// Real Docker regression on a dedicated disposable CI project only.
// The source changes below are synthetic image variants, not releases.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';

const project='bharatbox-update-ci',origin='http://localhost:8080';
const docker=(...args)=>execFileSync('docker',args,{stdio:'pipe',timeout:120_000}).toString().trim();
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');

test('healthy synthetic image update and failed image restore pre-update data in a new Compose project',{timeout:30*60_000},async()=>{
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert.equal(process.env.COMPOSE_PROJECT_NAME,project);
  const dir=await mkdtemp(join(tmpdir(),'bb-update-ci-'));
  const original=await readFile('Dockerfile','utf8');
  const key=join(dir,'key');
  await writeFile(key,randomBytes(32).toString('hex'),{mode:0o600});
  let cookie;
  const api=async(path,method='GET',body,status=200)=>{
    const response=await fetch(origin+'/api/'+path,{method,headers:{Origin:origin,Connection:'close',
      ...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':Buffer.isBuffer(body)?'application/octet-stream':'application/json'}:{})},
      body:body&&(Buffer.isBuffer(body)?body:JSON.stringify(body)),signal:AbortSignal.timeout(60_000)});
    assert.equal(response.status,status,`${method} ${path}`);
    return response;
  };
  const image=name=>docker('inspect','--format','{{.Image}}',docker('compose','-p',name,'ps','-q','api'));
  const update=name=>spawnSync('sh',['scripts/safe-update.sh','--snapshot-rollback',join(dir,name+'.gpg'),key],
    {encoding:'utf8',timeout:15*60_000,maxBuffer:20*1024*1024});
  try{
    cookie=(await api('auth/signup','POST',{email:randomUUID()+'@example.test',password:randomUUID()},201)).headers.get('set-cookie').split(';')[0];
    const bytes=Buffer.from('synthetic update recovery fixture\n'.repeat(1024));
    const session=await (await api('drive/uploads','POST',{name:'update-fixture.bin',bytes:bytes.length},201)).json();
    await api('drive/uploads/'+session.id+'/parts/1','PUT',bytes,204);
    const file=await (await api('drive/uploads/'+session.id+'/complete','POST')).json();
    const verify=async()=>{
      const records=await (await api('drive/items')).json();
      assert.ok(records.some(row=>row.id===file.id&&row.name==='update-fixture.bin'));
      const actual=Buffer.from(await (await api('drive/files/'+file.id)).arrayBuffer());
      assert.equal(checksum(actual),checksum(bytes));
    };
    await verify();
    const baseline=image(project);
    assert.ok(original.includes('ENV NODE_ENV=production'));
    const healthy=original.replace('ENV NODE_ENV=production','LABEL org.opencontainers.image.version="synthetic-ci-healthy"\nENV NODE_ENV=production');
    await writeFile('Dockerfile',healthy);
    const good=update('healthy');
    assert.equal(good.status,0,'healthy candidate did not pass');
    const healthyImage=image(project);
    assert.notEqual(healthyImage,baseline);
    await verify();
    // Fail only this disposable image. Its API exits before passing healthcheck.
    const broken=healthy.replace('ENV NODE_ENV=production',"RUN printf '\\nprocess.exit(70);\\n' >> dist/server.js\nENV NODE_ENV=production");
    await writeFile('Dockerfile',broken);
    const bad=update('broken');
    assert.equal(bad.status,1,'failed candidate must report failure, even after recovery');
    const recovered=/Snapshot rollback healthy in recovery project: (bharatbox-update-ci-recovered-[a-f0-9]+)\b/.exec(bad.stderr||'')?.[1];
    assert.ok(recovered,'snapshot rollback did not open an isolated recovered project');
    assert.equal(docker('compose','-p',project,'ps','--status','running','-q'),'','failed project must remain stopped');
    assert.equal(image(recovered),healthyImage,'recovery must use the cached healthy image');
    await verify();
    console.log('PASS synthetic healthy/broken candidate updates, original project stopped, cached image and snapshot data restored with matching digest');
  }finally{
    await writeFile('Dockerfile',original);
    const projects=JSON.parse(docker('compose','ls','--all','--format','json'));
    for(const item of projects){
      if(item.Name===project||/^bharatbox-update-ci-recovered-[a-f0-9]+$/.test(item.Name)){
        docker('compose','-p',item.Name,'down','--volumes','--remove-orphans');
      }
    }
    await rm(dir,{recursive:true,force:true});
  }
});
