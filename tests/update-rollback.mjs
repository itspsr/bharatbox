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

test('Compose opts out of Watchtower unless monitoring is explicitly requested',()=>{
  for(const enabled of [false,true]){
    const env={...process.env};
    delete env.BB_WATCHTOWER_NOTIFY;
    if(enabled)env.BB_WATCHTOWER_NOTIFY='true';
    const output=execFileSync('docker',['compose','-f','compose.yaml','config','--format','json'],
      {env,stdio:'pipe',timeout:30000});
    const {services}=JSON.parse(output.toString());
    assert.ok(services.web&&services.api&&services.db);
    for(const service of Object.values(services)){
      assert.equal(service.labels['com.centurylinklabs.watchtower.enable'],String(enabled));
      assert.equal(service.labels['com.centurylinklabs.watchtower.monitor-only'],'true');
    }
  }
});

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
  const runner=(name=project)=>spawnSync('python',['-m','scripts.host_operations','--state-dir',dir,'--update-dir',dir,'--update-key',key],
    {env:{...process.env,COMPOSE_PROJECT_NAME:name},encoding:'utf8',timeout:15*60_000,maxBuffer:20*1024*1024});
  const status=(name,id)=>docker('compose','-p',name,'exec','-T','db','psql','-XqAt','-U','bharatbox','-d','bharatbox',
    '-c',`SELECT status FROM host_operations WHERE id='${id}'`);
  const update=async()=>{
    const id=randomUUID();
    docker('compose','-p',project,'exec','-T','db','psql','-XqAt','-U','bharatbox','-d','bharatbox',
      '-c',`INSERT INTO host_operations(id,action) VALUES('${id}','update')`);
    const result=runner();
    assert.equal(result.status,0,'host update runner failed to persist result');
    const receipt=JSON.parse(await readFile(join(dir,'host-operation.json'),'utf8'));
    assert.equal(receipt.id,id);
    return {id,receipt};
  };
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
    const good=await update();
    assert.equal(good.receipt.state,'success');
    assert.equal(status(project,good.id),'success');
    const healthyImage=image(project);
    assert.notEqual(healthyImage,baseline);
    await verify();
    // Fail only this disposable image. Its API exits before passing healthcheck.
    const broken=healthy.replace('ENV NODE_ENV=production',"RUN printf '\\nprocess.exit(70);\\n' >> dist/server.js\nENV NODE_ENV=production");
    await writeFile('Dockerfile',broken);
    const bad=await update();
    assert.equal(bad.receipt.state,'rolled_back','failed candidate must report rollback');
    const recovered=JSON.parse(docker('compose','ls','--all','--format','json')).find(item=>/^bharatbox-update-ci-recovered-[a-f0-9]+$/.test(item.Name))?.Name;
    assert.ok(recovered,'snapshot rollback did not open an isolated recovered project');
    assert.equal(docker('compose','-p',project,'ps','--status','running','-q'),'','failed project must remain stopped');
    assert.equal(image(recovered),healthyImage,'recovery must use the cached healthy image');
    await verify();
    assert.equal(runner(recovered).status,0,'recovered receipt reconciliation failed');
    assert.equal(status(recovered,bad.id),'rolled_back');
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
