/* global el, api, refresh, report, unseal, stageVault, newRecoveryKey */
const desk=el('desk')
let revision=0
const sheet=el('sheet')
for(let i=0;i<24;i++){
 const input=document.createElement('input')
 input.setAttribute('aria-label','ABC'[i%3]+(1+Math.floor(i/3)))
 input.maxLength=160
 sheet.append(input)
}
function sum(){
 const numbers=Array.from(sheet.children,x=>Number(x.value)).filter(Number.isFinite)
 el('total').textContent='Sum · '+numbers.reduce((a,b)=>a+b,0)
}
sheet.oninput=sum
async function init(){
 const data=await api('/desk')
 revision=data.revision
 el('notes').value=data.notes||''
 el('task').value=data.task||''
 el('when').value=data.when||''
 Array.from(sheet.children).forEach((x,i)=>x.value=data.cells?.[i]||'')
 sum()
 desk.hidden=false
 if(data.when&&Date.parse(data.when)<=Date.now())el('due').textContent='Due · '+data.task
}
if(location.hostname==='127.0.0.1')init().catch(report)
el('save').onclick=async()=>{
 try{
  const saved=await api('/desk',JSON.stringify({revision,notes:el('notes').value,task:el('task').value,when:el('when').value,cells:Array.from(sheet.children,x=>x.value)}))
  revision=saved.revision
  el('saved').textContent='Saved on this computer'
 }catch{el('saved').textContent='Could not save. Copy edits before reloading to check for conflicts.'}
}
desk.oninput=()=>el('saved').textContent='Unsaved changes'
function exportFile(file){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(file)
 link.download=file.name
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
el('recover').onclick=()=>exportFile(new File([newRecoveryKey()],'BharatBox-recovery.txt'))
async function vault(protect){
 const file=el('private').files[0], password=el('pass').value, backup=el('backup').files[0]
 const state=el('state')
 let staged
 try{
  if(!file||backup?.size>128||protect&&(!backup||password.length<12))throw Error()
  const recovery=backup?(await backup.text()).trim():''
  state.textContent='Processing on this computer…'
  const credential=recovery?{recovery}:{password}
  if(!protect&&await file.slice(0,4).text()==='BBV1'){
   exportFile(await unseal(file,credential))
  }else{
   staged=await stageVault(file,credential,protect?{password,recovery}:undefined)
   if(protect)await sendFile(staged.file)
   else exportFile(staged.file)
  }
  state.textContent=protect?'Saved · check Drive':'Check Downloads'
  el('pass').value=''
  if(protect)await refresh()
 }catch{state.textContent='Check file, recovery file, passphrase and free space.'}
 finally{if(staged)setTimeout(staged.remove,protect?0:60000)}
}
el('lock').onclick=()=>vault(true)
el('unlock').onclick=()=>vault(false)
async function sendFile(file){
 const {id}=await api('/new',JSON.stringify({name:file.name,size:file.size}))
 let offset=0
 while(offset<file.size){
  const data=await api('/part/'+id,file.slice(offset,offset+2097152),offset)
  offset=data.offset
 }
}
