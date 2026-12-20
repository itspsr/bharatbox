import {fork} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'

test('pre-existing originals return a duplicate receipt after a process restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'bb-restore-'))
 try{
  for(const duplicate of [false,true]){
   const child=fork('portable/server.cjs',[],{env:{...process.env,BB_DATA:dir,BB_TEST:'1',BB_PORT:'18774'}})
   try{
    const [url]=await once(child,'message')
    const [base,key]=url.split('/#')
    const request=async(path,body)=>{
     const result=await fetch(base+path,{method:body?'POST':'GET',body,headers:{Authorization:'Bearer '+key,'X-Offset':'0'}})
     assert.equal(result.status,200)
     return result.json()
    }
    const {id}=await request('/new',JSON.stringify({name:'sample.jpg',size:6}))
    assert.equal((await request('/part/'+id,'sample')).duplicate,duplicate)
    const list=await request('/photos')
    assert.equal(list.photos.length,1)
    const item=list.photos[0]
    assert.equal(await (await fetch(base+'/file/'+item.hash+'?k='+item.key)).text(),'sample')
   }finally{child.kill();await once(child,'close')}
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
})
