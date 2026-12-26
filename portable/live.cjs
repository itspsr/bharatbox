/* eslint-disable @typescript-eslint/no-require-imports */
const {WebSocketServer}=require('ws')
const Y=require('yjs')

module.exports=function live(server,db,origin,admin,remote,invite,storageAvailable=()=>true){
 const hub=new WebSocketServer({server,path:'/live',maxPayload:2**20,perMessageDeflate:false,
  verifyClient:({req})=>(req.headers.origin===origin && req.headers.host===origin.slice(7))||Boolean(remote&&req.headers.origin===remote&&req.headers.host===remote.slice(8))})
 db.exec('CREATE TABLE IF NOT EXISTS live_sheet(id INTEGER PRIMARY KEY,state BLOB NOT NULL)')
 db.exec('CREATE TABLE IF NOT EXISTS sheet_versions(id INTEGER PRIMARY KEY,at INTEGER,actor TEXT,label TEXT,cells TEXT)')
 const recordVersion=db.prepare('INSERT INTO sheet_versions(at,actor,label,cells) VALUES(?,?,?,?)')
 const doc=new Y.Doc()
 const record=db.prepare('SELECT state FROM live_sheet WHERE id=1').get()
 if(record)Y.applyUpdate(doc,record.state)
 const peers=new Set()
 function save(next,actor,label){
  const state=Y.encodeStateAsUpdate(next)
  if(state.length>900000)throw Error('Sheet full')
  db.exec('BEGIN IMMEDIATE')
  try{
   db.prepare('INSERT OR REPLACE INTO live_sheet VALUES(1,?)').run(state)
   recordVersion.run(Date.now(),actor,label,JSON.stringify(next.getMap('cells').toJSON()))
   db.exec('COMMIT')
  }catch(error){db.exec('ROLLBACK');throw error}
 }
 function presence(){
  for(const peer of peers)peer.send(JSON.stringify({online:peers.size,cursors:[...peers].filter(p=>p!==peer&&p.cell!==undefined).map(p=>p.cell)}))
 }
 hub.on('connection',(socket,req)=>{
  const shared=req.headers.origin!==origin
  const actor=shared?'Guest '+require('node:crypto').randomUUID().slice(0,6):'Owner'
  const timer=setTimeout(()=>socket.terminate(),5000)
  socket.on('error',()=>socket.terminate())
  socket.on('close',()=>{clearTimeout(timer);if(peers.delete(socket))presence()})
  socket.on('message',(bytes,binary)=>{
   if(shared&&socket.shared&&socket.revoked)return socket.close(1008)
   try{
    if(!storageAvailable())return socket.close(1011)
    if(!peers.has(socket)){
     if(binary||bytes.length>128)return socket.close(1008)
     if(shared){
      if(!invite||!invite.active||bytes.toString()!==invite.active)return socket.close(1008)
      socket.shared=true
     }else if(bytes.toString()!==admin)return socket.close(1008)
     clearTimeout(timer)
     peers.add(socket)
     socket.send(Y.encodeStateAsUpdate(doc))
     presence()
     return
    }
    if(!binary&&!shared&&bytes.length<300){
     const cmd=bytes.toString()
     if(cmd==='history'){
      socket.send(JSON.stringify({versions:db.prepare('SELECT id,at,actor,label FROM sheet_versions ORDER BY id DESC LIMIT 200').all()}))
      return
     }
     if(cmd.startsWith('mark:')&&cmd.slice(5).trim()){
      save(doc,actor,cmd.slice(5,65))
      return
     }
     if(/^restore:[0-9]+$/.test(cmd)){
      const row=db.prepare('SELECT cells FROM sheet_versions WHERE id=?').get(Number(cmd.slice(8)))
      if(!row)return
      const candidate=new Y.Doc()
      Y.applyUpdate(candidate,Y.encodeStateAsUpdate(doc))
      const map=candidate.getMap('cells')
      candidate.transact(()=>{map.clear();for(const [k,v] of Object.entries(JSON.parse(row.cells)))map.set(k,v)})
      const diff=Y.encodeStateAsUpdate(candidate,Y.encodeStateVector(doc))
      save(candidate,actor,'Restore #'+cmd.slice(8))
      Y.applyUpdate(doc,diff)
      for(const peer of peers)peer.send(diff)
      return
     }
    }
    if(!binary){
     if(!/^cell:([0-9]|1[0-9]|2[0-3])$/.test(bytes.toString()))return socket.close(1003)
     socket.cell=Number(bytes.toString().slice(5))
     presence()
     return
    }
    const merged=Y.mergeUpdates([Y.encodeStateAsUpdate(doc),bytes])
    if(merged.length>900000)return socket.close(1009)
    const next=new Y.Doc()
    Y.applyUpdate(next,merged)
    const cells=next.getMap('cells')
    if(cells.size>24||Array.from(cells).some(([k,v])=>!/^([0-9]|1[0-9]|2[0-3])$/.test(k)||typeof v!=='string'||v.length>160))return socket.close(1008)
    const before=doc.getMap('cells')
    const changed=Array.from({length:24},(_,i)=>i).filter(i=>before.get(String(i))!==cells.get(String(i)))
    if(changed.length)save(next,actor,changed.map(i=>'ABC'[i%3]+(1+Math.floor(i/3))).join(', '))
    else db.prepare('INSERT OR REPLACE INTO live_sheet VALUES(1,?)').run(Y.encodeStateAsUpdate(next))
    Y.applyUpdate(doc,bytes)
    for(const peer of peers)peer.send(bytes)
   }catch{socket.close(1011)}
  })
 })
 return ()=>{for(const peer of [...peers])if(peer.shared){peer.revoked=true;peers.delete(peer);peer.close(1008)}presence()}
}
