import {readSync,closeSync,statSync,openSync,createReadStream,writeFileSync,truncateSync,mkdtempSync,rmSync,appendFileSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {readFileSync} from "node:fs"
import {checkpointSeal,openStream,newRecoveryKey,consumingSink} from '../apps/web/app/vault-crypto.ts'
// Read bounded windows with 64-bit offsets even on runtimes with 32-bit Blob sizes.
function openAsBlob(path){
 const size=statSync(path).size
 return {size,stream:()=>createReadStream(path),slice(start,end){
  const bytes=new Uint8Array(Math.max(0,Math.min(end,size)-start))
  const fd=openSync(path,'r')
  try{assert.equal(readSync(fd,bytes,0,bytes.length,start),bytes.length)}finally{closeSync(fd)}
  return bytes.length>2048?{arrayBuffer:async()=>bytes.buffer}:new Blob([bytes])
 }}
}
const child=process.argv[2]
const pass=child?process.env.BB_TEST_PASS:randomUUID(),recovery=child?process.env.BB_TEST_RECOVERY:newRecoveryKey()
const dir=child||mkdtempSync(join(tmpdir(),'bb-vault-'))
const file=join(dir,'source'),cipher=join(dir,'staged')
const size=Number(process.env.BB_MIB||32)*1024**2
try{
 if(!child){
  writeFileSync(file,randomUUID())
  truncateSync(file,size)
  const crash=spawnSync(process.execPath,['--import','tsx',process.argv[1],dir],{stdio:'inherit',env:{...process.env,BB_TEST_PASS:pass,BB_TEST_RECOVERY:recovery}})
  assert.ok(crash.signal==='SIGKILL'||process.platform==='win32'&&crash.status!==0)
  const partial=await openAsBlob(cipher)
  assert.ok(partial.size>4194304&&partial.size<size)
  await assert.rejects(openStream(partial,{password:randomUUID()},async()=>{}))
  rmSync(cipher)
 }
 const source=await openAsBlob(file)
 Object.defineProperty(source,'name',{value:'sample.bin'})

 let writes=0
 await checkpointSeal(source,{password:pass,recovery},consumingSink(async block=>{
  appendFileSync(cipher,block)
  if(child&&++writes===2)process.kill(process.pid,'SIGKILL')
 },true),{
   async get(i){if(!child&&i<=0)return new Uint8Array(readFileSync(join(dir,'saved'+i)))},
   async put(i,bytes){if(i<=0){assert.ok(child);writeFileSync(join(dir,'saved'+i),bytes,{flag:'wx'})}}
 })
 const a=createHash('sha256'),b=createHash('sha256')
 for await(const bytes of source.stream())a.update(bytes)
 const name=await openStream(await openAsBlob(cipher),{recovery},consumingSink(async bytes=>{b.update(bytes)}))
 assert.equal(name,source.name)
 assert.equal(a.digest('hex'),b.digest('hex'))
 const peak=Math.ceil(process.resourceUsage().maxRSS/1024)
 if(process.env.BB_MAX_MIB)assert.ok(process.resourceUsage().maxRSS<=Number(process.env.BB_MAX_MIB)*1024,'Vault RSS exceeded limit: '+peak+' MiB')
 console.log('Kill, reject, checkpoint resume and recovery passed',size,'bytes. Peak RSS MiB',Math.ceil(process.resourceUsage().maxRSS/1024))
}finally{if(!child)rmSync(dir,{recursive:true,force:true})}
