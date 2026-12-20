import * as Y from 'yjs'

if(location.hostname==='127.0.0.1'||location.protocol==='https:'&&location.pathname==='/shared'){
 const doc=new Y.Doc()
 const cells=doc.getMap('cells')
 const status=document.querySelector('#presence')
 const grid=document.querySelector('#live')
 const undo=new Y.UndoManager(cells)
 document.querySelector('#undo').onclick=()=>undo.undo()
 document.querySelector('#redo').onclick=()=>undo.redo()
 let socket
 const versions=document.querySelector('#versions')
 if(versions){
  const send=cmd=>{if(socket?.readyState===WebSocket.OPEN)socket.send(cmd);else status.textContent='Pehle reconnect karo'}
  document.querySelector('#history').onclick=()=>send('history')
  document.querySelector('#checkpoint').onclick=()=>{
   const label=prompt('Is copy ka naam?')?.trim()
   if(label){send('mark:'+label.slice(0,60));send('history')}
  }
  document.querySelector('#restoreSheet').onclick=()=>{
   if(versions.value&&confirm('Sabhi editors ke liye yeh copy wapas laayein?')){send('restore:'+versions.value);send('history')}
  }
 }
 for(let i=0;i<24;i++){
  const input=document.createElement('input')
  input.disabled=true
  input.maxLength=160
  input.setAttribute('aria-label','Live '+'ABC'[i%3]+(1+Math.floor(i/3)))
  input.onfocus=()=>{if(socket.readyState===WebSocket.OPEN)socket.send('cell:'+i)}
  input.oninput=()=>cells.set(String(i),input.value)
  grid.append(input)
 }
 cells.observe(event=>{
  for(const key of event.keysChanged){
   const input=grid.children[Number(key)]
   if(input&&input.value!==cells.get(key))input.value=cells.get(key)||''
  }
 })
 doc.on('update',(bytes,origin)=>{
  if(origin!=='server'&&socket.readyState===WebSocket.OPEN)socket.send(bytes)
 })
 function connect(){
  socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live')
  socket.binaryType='arraybuffer'
  let initial=true
  socket.onopen=()=>socket.send(location.hash.slice(1))
  socket.onmessage=({data})=>{
   if(typeof data==='string'){
    const info=JSON.parse(data)
    if(info.versions){
     versions.replaceChildren(...info.versions.map(v=>new Option(new Date(v.at).toLocaleString()+' · '+v.actor+' · '+v.label,v.id)))
     return
    }
    status.textContent=info.online+' online'
    Array.from(grid.children).forEach((input,i)=>input.style.background=info.cursors.includes(i)?'#fff0b4':'')
    return
   }
   Y.applyUpdate(doc,new Uint8Array(data),'server')
   if(initial){
    initial=false
    socket.send(Y.encodeStateAsUpdate(doc))
    for(const input of grid.children)input.disabled=false
   }
  }
  socket.onclose=event=>{
   const retry=![1008,1009,1011].includes(event.code)
   status.textContent=retry?'Offline · tab khula rakho, reconnect ho raha hai':'Save nahi hua · edits copy karo'
   if(retry)setTimeout(connect,2000)
  }
 }
 connect()
}
