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
  for(const [index,name] of ['car insurance.jpg','car insurance old family receipts.jpg','papa PAN.png'].entries()){
   const {id}=await request('/new',JSON.stringify({name,size:1}))
   await request('/part/'+id,String(index))
  }
  for(const [query,name] of [['car insurance','car insurance.jpg'],['papa ka PAN','papa PAN.png'],['Goa trip 2025','Goa trip 2025.jpg']]){
   assert.equal((await request('/photos?q='+encodeURIComponent(query))).photos[0].name,name)
  }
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

test('eight portable languages have the same non-empty action labels',async()=>{
 const {readFileSync}=await import('node:fs')
 const source=readFileSync('portable/server.cjs','utf8')
 const rows=source.split('const labels=[')[1].split('\n]')[0].trim().split('\n')
 assert.equal(rows.length,8)
 for(const row of rows)assert.equal(row.match(/'[^']+'/g)?.length,3)
})

test('agent checkpoint preserves workspace across a stop and restart',async()=>{
 const dir=mkdtempSync(tmpdir()+'/bb-')
 try{
  for(const write of [true,false]){
   const child=fork('portable/server.cjs',[],{silent:true,env:{...process.env,BB_PORT:'18756',BB_TEST:'1',BB_DATA:dir,BB_AGENT:'1'}})
   try{
    const [url]=await once(child,'message')
    const [base,key]=url.split('/#')
    const body=write?JSON.stringify({revision:0,notes:'sample',cells:Array(24).fill('')}):undefined
    const answer=await fetch(base+'/desk',{method:write?'POST':'GET',headers:{Authorization:'Bearer '+key},body})
    assert.equal(answer.status,200)
    if(!write)assert.equal((await answer.json()).notes,'sample')
   }finally{
    child.stdin.end('stop\n')
    const [code]=await once(child,'exit')
    assert.equal(code,0)
   }
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('portable locale matrix has eight populated columns and connected controls',async()=>{
 const {readFileSync}=await import('node:fs')
 const source=readFileSync('portable/server.cjs','utf8')
 const translations=JSON.parse(readFileSync('portable/locale.json','utf8'))
 for(const [key,values] of Object.entries(translations)){
  assert.equal(values.length,8)
  assert.ok(values.every(x=>x.trim().length))
  assert.ok(['one','other'].includes(key)||source.includes('id="'+key+'"'),key)
 }
})

test('five editors converge over WebSockets, merge offline work and revoke a guest',async()=>{
 const {createServer}=await import('node:http')
 const {DatabaseSync}=await import('node:sqlite')
 const {WebSocket}=await import('ws')
 const {default:live}=await import('./live.cjs')
 const {createRequire}=await import('node:module')
 const Y=createRequire(import.meta.url)('yjs')
 const db=new DatabaseSync(':memory:'),server=createServer()
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const host='127.0.0.1:'+server.address().port,origin='http://'+host
 const remote='https://test.family.ts.net',invite={active:crypto.randomUUID()},admin=crypto.randomUUID()
 const revoke=live(server,db,origin,admin,remote,invite)
 const sockets=[]
 async function connect(shared,credential,doc){
  const ws=new WebSocket('ws://'+host+'/live',{origin:shared?remote:origin,headers:{Host:shared?remote.slice(8):host}})
  sockets.push(ws)
  ws.on('message',(data,binary)=>{if(binary)Y.applyUpdate(doc,data,'network')})
  await once(ws,'open')
  ws.send(credential)
  return ws
 }
 const docs=Array.from({length:5},()=>new Y.Doc())
 async function until(check){
  for(let i=0;i<100;i++){
   if(check())return
   await new Promise(resolve=>setTimeout(resolve,20))
  }
  assert.fail('Convergence timeout')
 }
 try{
  const bad=await connect(true,admin,new Y.Doc())
  assert.equal((await once(bad,'close'))[0],1008)
  const users=await Promise.all(docs.map((doc,i)=>connect(i!==0,i?invite.active:admin,doc)))
  users[0].send('mark:Blank')
  await until(()=>db.prepare("SELECT id FROM sheet_versions WHERE label='Blank'").get())
  docs.forEach((doc,i)=>{
   doc.getMap('cells').set(String(i),'edit'+i)
   users[i].send(Y.encodeStateAsUpdate(doc))
  })
  await until(()=>docs.every(d=>d.getMap('cells').size===5))
  users[0].send('mark:Family')
  await until(()=>db.prepare("SELECT id FROM sheet_versions WHERE label='Family'").get())
  const saved=db.prepare("SELECT id FROM sheet_versions WHERE label='Family'").get().id
  users[4].close()
  await once(users[4],'close')
  for(const i of [0,4])docs[i].getMap('cells').set('5','change'+i)
  users[0].send(Y.encodeStateAsUpdate(docs[0]))
  users[4]=await connect(true,invite.active,docs[4])
  users[4].send(Y.encodeStateAsUpdate(docs[4]))
  await until(()=>docs.every(d=>d.getMap('cells').get('5')&&d.getMap('cells').get('5')===docs[0].getMap('cells').get('5')))
  users[0].send('restore:'+saved)
  await until(()=>docs.every(d=>!d.getMap('cells').has('5')))
  assert.equal(db.prepare('SELECT label FROM sheet_versions ORDER BY id DESC LIMIT 1').get().label,'Restore #'+saved)
  users[0].send('restore:'+db.prepare("SELECT id FROM sheet_versions WHERE label='Blank'").get().id)
  await until(()=>docs.every(d=>d.getMap('cells').size===0))
  invite.active=null
  revoke()
  await until(()=>users.slice(1).every(ws=>ws.readyState===WebSocket.CLOSED))
  assert.equal(users[0].readyState,WebSocket.OPEN)
 }finally{
  sockets.forEach(ws=>ws.terminate())
  server.close()
  db.close()
 }
})

test('private address selection, first phone binding and timed lockout',async()=>{
 const {default:net}=await import('./network.cjs')
 assert.deepEqual(net.addresses({wifi:['192.168.43.2','10.1.1.1','192.168.43.2','8.8.8.8','127.0.0.1'].map(address=>({address,family:'IPv4'}))}),['192.168.43.2','10.1.1.1'])
 const check=net.admission()
 for(let i=0;i<6;i++)assert.equal(check('a',false,0),403)
 assert.equal(check('a',true,500),429)
 assert.equal(check('a',true,59999),429)
 assert.equal(check('a',true,60000),200)
 assert.equal(check('b',true,60002),403)
})

for(const version of [20,21,22,23])test('portable 2.'+version%10+' migration dry run, rollback and idempotence',async()=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {default:migrate}=await import('./migrate.cjs')
 const {readdirSync}=await import('node:fs')
 const dir=mkdtempSync(tmpdir()+'/bb-migrate-')
 const file=dir+'/photos.sqlite'
 try{
  const old=new DatabaseSync(file)
  old.exec("CREATE TABLE photos(hash TEXT PRIMARY KEY,name TEXT,size INTEGER,added INTEGER);INSERT INTO photos VALUES('sample','Family.txt',7,1)")
  if(version>=21)old.exec('CREATE TABLE desk(id INTEGER PRIMARY KEY,revision INTEGER,data TEXT);INSERT INTO desk VALUES(1,7,\'{}\');CREATE TABLE trash(hash TEXT PRIMARY KEY)')
  if(version>=22)old.exec('CREATE TABLE live_sheet(id INTEGER PRIMARY KEY,state BLOB NOT NULL)')
  if(version>=23)old.exec('CREATE TABLE sheet_versions(id INTEGER PRIMARY KEY,at INTEGER,actor TEXT,label TEXT,cells TEXT)')
  old.close()
  assert.equal(migrate(dir,{dry:true}).action,'upgrade')
  assert.deepEqual(readdirSync(dir),['photos.sqlite'])
  assert.throws(()=>migrate(dir,{verify(){throw Error('power interruption')}}),/interruption/)
  const check=new DatabaseSync(file,{readOnly:true})
  assert.equal(check.prepare('PRAGMA user_version').get().user_version,0)
  check.close()
  const db=migrate(dir)
  assert.equal(db.prepare("SELECT name FROM search WHERE search MATCH 'Family'").get().name,'Family.txt')
  if(version>=21)assert.equal(db.prepare('SELECT revision FROM desk').get().revision,7)
  db.close()
  assert.equal(migrate(dir,{dry:true}).action,'unchanged')
  assert.equal(readdirSync(dir).filter(n=>n.startsWith('before-v3-')).length,2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('storage checks reject disk-full writes and partial schemas without replacing user files',async()=>{
 const {default:migrate}=await import('./migrate.cjs')
 const {readiness}=await import('./health.cjs')
 const fs=await import('node:fs')
 const root=mkdtempSync(tmpdir()+'/bb-')
 const db=migrate(root)
 try{
  const before=fs.readdirSync(root)
  assert.equal(readiness(db,root,true),null)
  assert.equal(readiness(db,root,false,{statfsSync:()=>({bavail:0,bsize:4096})}),'BB_LOW_SPACE')
  assert.equal(readiness(db,root,true,{...fs,fsyncSync(){throw Error('ENOSPC')}}),'BB_STORAGE')
  assert.deepEqual(fs.readdirSync(root),before)
  db.exec('DROP TABLE pending')
  assert.equal(readiness(db,root,true),'BB_SCHEMA')
  assert.throws(()=>migrate(root,{dry:true}))
 }finally{db.close();rmSync(root,{recursive:true,force:true})}
})
