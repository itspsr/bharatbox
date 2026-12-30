// Run against a disposable local Compose stack. Never reuse a real account.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const base=new URL(process.env.TEST_ORIGIN??'http://localhost:8080');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname)&&base.pathname==='/'&&!base.username&&!base.password);
const url=base.origin+'/api/webdav/';
const email=randomUUID()+'@example.test';
const request=async(path,method,body,cookie='')=>fetch(base.origin+'/api/'+path,{
  method,redirect:'error',headers:{Origin:base.origin,Cookie:cookie,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined
});
const signup=await request('auth/signup','POST',{email,password:randomUUID()});
assert.equal(signup.status,201);
const cookie=signup.headers.get('set-cookie').split(';')[0];
const credential=await request('auth/webdav','POST',{label:'disposable sync test'},cookie);
assert.equal(credential.status,201);
const {id,appPassword}=await credential.json();
const cwd=await mkdtemp(join(tmpdir(),'bb-webdav-'));
function run(command,args,env={},input){
  const result=spawnSync(command,args,{cwd,env:{PATH:process.env.PATH,HOME:cwd,...env},timeout:120000,input,encoding:'utf8'});
  // Client diagnostics can contain private values. Do not forward them to CI.
  if(command==='litmus'){
    for(const line of (result.stdout+'\n'+result.stderr).split('\n')){
      const status=line.match(/^\s*(?:[0-9]+[.]\s*)?([a-zA-Z_][a-zA-Z_0-9]*)\s*[:.]?\s+((?:pass|FAIL|SKIPPED|WARNING)(?:\b|$))/i);
      if(status)console.log('litmus '+status[1]+': '+status[2]);
    }
  }
  if(result.status!==0)throw new Error(command+' '+(command==='rclone'?args[0]:'compliance')+' failed ('+(result.error?.code??result.status)+')');
  return result.stdout;
}
try{
  const pass=run('rclone',['obscure','-'],{},appPassword+'\n').trim();
  const env={RCLONE_CONFIG_TEST_TYPE:'webdav',RCLONE_CONFIG_TEST_VENDOR:'other',RCLONE_CONFIG_TEST_URL:url,
    RCLONE_CONFIG_TEST_USER:email,RCLONE_CONFIG_TEST_PASS:pass};
  const client=(...args)=>run('rclone',[...args,'--config','/dev/null','--retries','1'],env);
  const bytes=Buffer.from('BharatBox calibration file\n'.repeat(1024));
  await writeFile(join(cwd,'original'),bytes);
  const name='यात्रा 1.txt';
  client('mkdir','test:Camera');
  client('copyto','original','test:Camera/'+name);
  assert.ok(client('lsf','test:Camera').split('\n').includes(name));
  client('moveto','test:Camera/'+name,'test:Camera/moved.txt');
  client('copyto','test:Camera/moved.txt','recovered');
  assert.deepEqual(await readFile(join(cwd,'recovered')),bytes);
  client('deletefile','test:Camera/moved.txt');
  assert.equal(client('lsf','test:Camera').trim(),'');
  console.log('rclone round trip passed');
  if(process.argv.includes('--litmus')){
    run('litmus',['-k',url,email,appPassword],{TESTS:'basic copymove props http'});
    console.log('litmus Class 1 suites passed (basic, copymove, props, http; locks are Class 2)');
  }
}finally{
  await rm(cwd,{recursive:true,force:true});
  assert.equal((await request('auth/webdav/'+id,'DELETE',undefined,cookie)).status,204);
}
