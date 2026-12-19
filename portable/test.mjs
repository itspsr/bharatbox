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
  for(const name of ['Goa trip 2025.jpg','copy.png']){
   const {id}=await request('/new',JSON.stringify({size:4,name}))
   const part='/part/'+id
   await request(part,'ab')
   assert.equal((await request(part)).offset,2)
   assert.equal((await request(part,'cd',2)).duplicate,name==='copy.png')
  }
  assert.equal((await request('/photos?q=goa+ka+trip')).photos.length,1)
  assert.equal((await request('/photos')).photos.length,1)
 }finally{child.kill();await once(child,'close');rmSync(dir,{recursive:true,force:true})}
})
