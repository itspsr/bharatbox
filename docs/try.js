const $=s=>document.querySelector(s)
const pane=$('#pane')
const end=Date.now()+900000
function tick(){
  const left=Math.ceil((end-Date.now())/1000)
  if(left<=0)return location.reload()
  $('#clock').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
}
setInterval(tick,1000)
addEventListener('pageshow',e=>e.persisted?location.reload():tick())
document.addEventListener('visibilitychange',tick)
function add(parent,tag,label='',click){
  const el=document.createElement(tag)
  el.textContent=label
  if(click)el.onclick=click
  parent.append(el)
  return el
}
function row(){
  const r=add(pane,'div')
  r.className='row'
  return r
}
function input(parent,label,value=''){
  const el=add(parent,'input')
  el.placeholder=label
  el.setAttribute('aria-label',label)
  el.value=value
  return el
}
const files=[new File(['Kolkata → Darjeeling\nTrain at 7am'],'Itinerary.txt'),new File(['Item,INR\nTrain,850\nStay,1800'],'Budget.csv')]
let trash=false, cards=true, sortMode='Default'
const previews = new Map()
function Drive(){
  pane.replaceChildren()
  const r=row()
  add(r,'strong',trash?'Trash':'My files')
  add(r,'button',trash?'Back to files':'Trash',()=>{trash=!trash;Drive()})
  if(!trash){
    add(pane,'p','Try a sample file up to 5 MB. Files stay in this tab.')
    const upload=input(pane,'Add file')
    upload.type='file'
    upload.onchange=()=>{
      const file=upload.files[0]
      if(!file)return
      if(file.size>5000000||files.length>=20)return add(pane,'p','Limit reached. Use up to 20 files of 5 MB each.')
      if (['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)) previews.set(file,URL.createObjectURL(file))
      files.push(file)
      Drive()
    }
  }
  const list=files.filter(f=>!!f.deleted===trash)
  if(!list.length)add(pane,'p','Nothing here yet.')
  if (!list.length) return
  const controls=row()
  const order=add(controls,'select')
  order.setAttribute('aria-label','Sort files')
  for (const label of ['Default','Name A–Z','Largest first']) add(order,'option',label)
  order.value=sortMode
  order.onchange=()=>{sortMode=order.value;Drive()}
  if(sortMode==='Name A–Z') list.sort((a,b)=>a.name.localeCompare(b.name))
  if(sortMode==='Largest first') list.sort((a,b)=>b.size-a.size)
  for(const label of ['Grid','List']){
    const toggle=add(controls,'button',label,()=>{cards=label==='Grid';Drive()})
    toggle.setAttribute('aria-pressed',String(cards===(label==='Grid')))
  }
  const container=add(pane,'div')
  if(cards) container.className='files-grid'
  for(const f of list){
    const line=add(container,'div')
    line.className='row'
    if(!trash && previews.has(f)){
      const view=add(line,'button','',()=>{
        $('dialog .action')?.remove()
        $('dialog img').src=previews.get(f)
        $('dialog').showModal()
      })
      view.className='file-photo'
      const img=add(view,'img')
      img.src=previews.get(f)
      img.alt='Preview '+f.name
    }
    add(line,'span',f.name)
    if(!trash)add(line,'button','Download',()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(f)
      a.download=f.name
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),10000)
    })
    add(line,'button',trash?'Restore':'Move to trash',()=>{f.deleted=!trash;Drive()})
  }
}
const favourites=new Set()
const photo=new Image()
photo.src='sample.jpg'
let filtered=false
function Photos(){
  pane.replaceChildren()
  const r=row()
  add(r,'strong',filtered?'Favourites':'Travel album')
  add(r,'button',filtered?'All photos':'Favourites · '+favourites.size,()=>{filtered=!filtered;Photos()})
  if(filtered&&!favourites.size)add(pane,'p','No favourites yet. Choose All photos, open a photo, then select Add favourite.')
  const grid=add(pane,'div')
  grid.className='grid'
  for(let i=0;i<9;i++){
    if(filtered&&!favourites.has(i))continue
    const x=i%3,y=Math.floor(i/3)
    const tile=add(grid,'button','',async()=>{
      await photo.decode()
      const c=document.createElement('canvas')
      const w=c.width=photo.width/3,h=c.height=photo.height/3
      c.getContext('2d').drawImage(photo,w*x,h*y,w,h,0,0,w,h)
      $('dialog img').src=c.toDataURL()
      $('dialog .action')?.remove()
      add($('dialog'),'button',favourites.has(i)?'Remove favourite':'Add favourite',()=>{
        if(favourites.has(i))favourites.delete(i)
        else favourites.add(i)
        $('dialog').close()
        Photos()
      }).className='action'
      $('dialog').showModal()
    })
    tile.setAttribute('aria-label','Photo '+(i+1))
    tile.style.backgroundImage='url(sample.jpg)'
    tile.style.backgroundPosition=x*50+'% '+y*50+'%'
    if(favourites.has(i))add(tile,'span','♥')
  }
}
const notes=['पहाड़ों की सैर\n\nPack a raincoat and a camera.']
let active=0
function Notes(){
  pane.replaceChildren()
  const r=row(),select=add(r,'select')
  select.setAttribute('aria-label','Choose note')
  notes.forEach((n,i)=>add(select,'option','Note '+(i+1)))
  select.selectedIndex=active
  select.onchange=()=>{active=select.selectedIndex;Notes()}
  add(r,'button','New note',()=>{active=notes.push('')-1;Notes();$('textarea').focus()})
  const area=add(pane,'textarea',notes[active])
  area.setAttribute('aria-label','Note')
  area.oninput=()=>notes[active]=area.value
  add(pane,'p','Changes saved in this tab until reset.')
}
const tasks=[{name:'Book train tickets'},{name:'Pack camera',done:true}]
function Reminders(){
  pane.replaceChildren()
  const r=row(),task=input(r,'New reminder')
  add(r,'button','Add',()=>{if(task.value.trim()){tasks.push({name:task.value});Reminders()}})
  for(const t of tasks){
    const line=row(),label=add(line,'label'),box=input(label,t.name)
    box.type='checkbox'
    box.checked=!!t.done
    label.append(' '+t.name)
    box.onchange=()=>t.done=box.checked
    add(line,'button','Delete',()=>{tasks.splice(tasks.indexOf(t),1);Reminders()})
  }
}
const budget=[['Train',2,850],['Hotel',3,1800],['Tea',4,30]]
function Sheets(){
  pane.replaceChildren()
  const table=add(pane,'table')
  table.innerHTML='<thead><tr><th>Trip</th><th>Qty</th><th>₹ each</th><th>Total</th></tr></thead>'
  const body=add(table,'tbody'),total=add(pane,'h2')
  function sum(){
    let amount=0
    budget.forEach((b,i)=>{
      const value=b[1]*b[2]
      body.rows[i].cells[3].textContent=value.toLocaleString('en-IN')
      amount+=value
    })
    total.textContent='₹'+amount.toLocaleString('en-IN')
  }
  budget.forEach((b,i)=>{
    const tr=body.insertRow()
    b.forEach((v,j)=>{
      const field=input(tr.insertCell(),['Item','Quantity','Price'][j]+' '+(i+1),v)
      if(j){field.type='number';field.min=0;field.max=1000000}
      field.oninput=()=>{b[j]=j?Math.min(1e6,Math.max(0,Number(field.value))):field.value;sum()}
    })
    tr.insertCell()
  })
  sum()
  add(pane,'button','Add row',()=>{budget.push(['',1,0]);Sheets()})
}
let message='Sample booking · BB-2026',sealed,key,busy=false
async function Vault(){
  pane.replaceChildren()
  add(pane,'p','Try AES-GCM with a temporary key in this tab. Use sample text only. Anyone in this tab can unlock it.')
  const area=add(pane,'textarea',sealed?btoa(String.fromCharCode(...new Uint8Array(sealed.bytes))):message)
  area.maxLength=2000
  area.readOnly=!!sealed||busy
  area.setAttribute('aria-label','Vault sample')
  area.oninput=()=>message=area.value
  const button=add(pane,'button',sealed?'Unlock sample':'Lock sample',async()=>{
    busy=true
    button.disabled=area.readOnly=true
    try{
      if(sealed){
        message=new TextDecoder().decode(await crypto.subtle.decrypt(sealed.params,key,sealed.bytes))
        sealed=null
      }else{
        key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
        const params={name:'AES-GCM',iv:crypto.getRandomValues(new Uint8Array(12))}
        sealed={params,bytes:await crypto.subtle.encrypt(params,key,new TextEncoder().encode(message))}
        message=''
      }
      busy=false
      if(button.isConnected||$('h1').textContent==='Vault')Vault()
    }catch{
      busy=false
      if(button.isConnected){button.disabled=false;area.readOnly=!!sealed;add(pane,'p','Encryption requires a browser with Web Crypto over HTTPS.')}
    }
  })
  button.disabled=busy
  button.className='action'
}
const apps=[Drive,Photos,Notes,Reminders,Sheets,Vault]
const visited=new Set()
function finishDemo(){
  if($('#finish').hidden)return
  $('#finish').hidden=true
  $('#thanks').hidden=false
}
$('#finish').onclick=finishDemo
$('#dismiss').onclick=()=>{ $('#thanks').hidden=true }
for(const app of apps){
  const link=add($('nav'),'button',app.name,()=>{
    for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b===link))
    $('h1').textContent=app.name
    app()
    visited.add(app)
    if(visited.size===apps.length)finishDemo()
  })
}
const requestedApp = new URLSearchParams(location.search).get('app')
const startIndex = apps.findIndex(app => app.name.toLowerCase() === requestedApp)
if (requestedApp && location.protocol !== 'file:') history.replaceState(null, '', location.pathname)
document.querySelectorAll('nav button')[Math.max(0, startIndex)].click()
