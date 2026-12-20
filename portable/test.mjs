import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import test from 'node:test'
test('private uploads, chunk recovery, SHA dedup and Hindi filler search',async()=>{
 const dir=mkdtempSync(tmpdir()+'/bb-')
 const child=fork('portable/server.cjs',[],{env:{...process.env,BB_PORT:'18754',BB_TEST:'1',BB_DATA:dir}})
 try{
  const [url]=await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('startup')})])
  const [base,key]=url.split('/#')
  const request=async(path,body,offset=0)=>{const r=await fetch(base+path,{method:body?'POST':'GET',body,headers:{'X-Offset':String(offset),Authorization:'Bearer '+key}});assert.equal(r.status,200);return r.json()}
  assert.equal((await fetch(base+'/photos')).status,403)
  await (await import('./contract.cjs')).default(base,{Authorization:'Bearer '+key})
  for(const name of ['Goa trip 2025.jpg','copy.png']){
   const {id}=await request('/new',JSON.stringify({size:4,name}))
   const part='/part/'+id
   await request(part,'ab')
   assert.equal((await request(part)).offset,2)
   assert.equal((await request(part,'cd',2)).duplicate,name==='copy.png')
  }
  assert.equal((await request('/photos?q=goa+ka+trip')).photos.length,1)
  const photo=(await request('/photos?q=goa')).photos[0]
  await request('/trash/'+photo.hash,'go')
  assert.equal((await request('/photos?q=goa')).photos.length,0)
  assert.equal((await request('/trash')).photos.length,1)
  await request('/restore/'+photo.hash,'go')
  assert.equal((await request('/photos')).photos.length,2)
 }finally{child.kill();await once(child,'close');rmSync(dir,{recursive:true,force:true})}
})

test('restart with fresh session, digest mismatch and byte recovery',async()=>{
 const dir=mkdtempSync(tmpdir()+'/bb-')
 let child
 async function start(){
  child=fork('portable/server.cjs',[],{env:{...process.env,BB_PORT:'18755',BB_TEST:'1',BB_DATA:dir}})
  const [url]=await once(child,'message')
  const [base,key]=url.split('/#')
  return (path,body,offset=0)=>fetch(base+path,{method:body?'POST':'GET',body,headers:{'X-Offset':String(offset),Authorization:'Bearer '+key}})
 }
 async function stop(){child.kill();await once(child,'close')}
 try{
  let send=await start()
  const info={size:3,name:'papa PAN.jpg',sha:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'}
  const {id}=await (await send('/new',JSON.stringify(info))).json()
  await send('/part/'+id,'ab')
  await stop()
  send=await start()
  assert.equal((await send('/new',JSON.stringify({...info,resume:id}))).status,200)
  assert.equal((await (await send('/part/'+id)).json()).offset,2)
  assert.equal((await send('/part/'+id,'c',2)).status,200)
  const result=await (await send('/photos?q=papa+ka+PAN')).json()
  assert.equal(result.photos[0].hash,info.sha)
  const bad=await (await send('/new',JSON.stringify(info))).json()
  assert.equal((await send('/part/'+bad.id,'xyz')).status,422)
  assert.equal((await (await send('/photos')).json()).photos.length,1)
 }finally{await stop();rmSync(dir,{recursive:true,force:true})}
})

test('seven portable languages have the same non-empty action labels',async()=>{
 const {readFileSync}=await import('node:fs')
 const source=readFileSync('portable/server.cjs','utf8')
 const rows=source.split('const labels=[')[1].split('\n]')[0].trim().split('\n')
 assert.equal(rows.length,7)
 for(const row of rows)assert.equal(row.match(/'[^']+'/g)?.length,3)
})
