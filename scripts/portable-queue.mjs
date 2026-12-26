import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'bbq-'))
let child,base,auth
async function restart(){
 if(child){ child.kill('SIGKILL');await once(child,'exit') }
 child=fork('portable/server.cjs',[],{env:{...process.env,BB_TEST:'1',BB_DATA:dir,BB_PORT:'19852'}})
 const [url]=await once(child,'message')
 ;[base,auth]=url.split('/#')
}
async function request(path,body,offset=0){
 const r=await fetch(base+path,{method:body?'POST':'GET',body,headers:{'X-Offset':String(offset),Authorization:'Bearer '+auth,Connection:'close'}})
 assert.equal(r.status,200)
 return r.json()
}
try{
 await restart()
 for(let i=0;i<1100;i++){
  let b=Buffer.from('synthetic-family-'+i%1000)
  let info={size:b.length,name:'sample'+i+'.jpg',sha:createHash('sha256').update(b).digest('hex')}
  let {id}=await request('/new',JSON.stringify(info))
  let path='/part/'+id
  await request(path,b.subarray(0,6))
  if(i%100===50){
   await restart()
   await request('/new',JSON.stringify({...info,resume:id}))
   assert.equal((await request(path)).offset,6)
  }
  let out=await request(path,b.subarray(6),6)
  assert.equal(out.duplicate,i>=1000)
 }
 const db=new DatabaseSync(dir+'/photos.sqlite',{readOnly:true})
 const rows=db.prepare('SELECT hash FROM photos').all()
 assert.equal(rows.length,1000)
 for(const row of rows)assert.equal(createHash('sha256').update(readFileSync(dir+'/'+row.hash)).digest('hex'),row.hash)
 db.close()
 console.log('1000 hashes, 100 duplicates, 11 process kills passed')
}finally{if(child&&child.exitCode===null&&!child.signalCode){child.kill();await once(child,'exit')}
 rmSync(dir,{recursive:true,force:true})}
