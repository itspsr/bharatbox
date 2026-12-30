import {createUniver, LocaleType} from '@univerjs/presets'
import {LOCALE_META} from '@univerjs/core'
import {UniverSheetsCorePreset} from '@univerjs/preset-sheets-core'
import en from '@univerjs/preset-sheets-core/locales/en-US'
import '@univerjs/preset-sheets-core/lib/index.css'
import Excel from 'exceljs'
import Papa from 'papaparse'
import Chart from 'chart.js/auto'
import {workspaceText} from '../apps/web/app/workspace-copy'
import {language} from '../apps/web/app/polish-copy'
import {gridLocale} from './grid-locale'

const el=id=>document.getElementById(id)
const title=el('title'), files=el('files')
let lang='en'
try{lang=language(localStorage.getItem('bharatbox-language'))}catch{/* storage unavailable */}
const tr=text=>workspaceText(lang,text)
let statusKey='',statusNumber
function renderStatus(){el('status').textContent=tr(statusKey).replace('{n}',()=>String(statusNumber))}
function localize(){
 if(statusKey)renderStatus()
 document.documentElement.lang=lang==='hinglish'?'hi-Latn':lang
 for(const [id,label] of Object.entries({save:'Save',new:'New',plot:'Chart A/B',remove:'Delete',undo:'Undo workbook change'}))el(id).textContent=tr(label)
 files.setAttribute('aria-label',tr('Saved workbooks'))
 title.setAttribute('aria-label',tr('Workbook title'))
 el('import-label').textContent=tr('Import')+' '
 const option=Array.from(files.options).find(option=>!option.value)
 if(option)option.text=tr('New workbook')
}
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='bharatbox-language')return
 lang=language(event.data.lang);localize();applyGridLanguage()
})
localize()

const message=(key,n)=>{statusKey=key;statusNumber=n;renderStatus()}
let id, revision, chart, book, confirmedTitle, undo, busy=false
// The pinned core also uses locale metadata for document fields and bidi
// handling. Register our two custom locale IDs before activating them.
Object.assign(LOCALE_META,{
 hiIN:{name:'हिन्दी',tag:'hi-IN',direction:'ltr'},
 hiLatn:{name:'Hinglish',tag:'hi-Latn-IN',direction:'ltr'}
})
const {univerAPI:api}=createUniver({
 locale:LocaleType.EN_US, locales:{[LocaleType.EN_US]:en},
 presets:[UniverSheetsCorePreset({container:'grid'})]
})
const loadedGridLanguages=new Set(['en'])
function applyGridLanguage(){
 const locale=lang==='hi'?'hiIN':lang==='hinglish'?'hiLatn':LocaleType.EN_US
 if(!loadedGridLanguages.has(lang)){
  api.loadLocales(locale,gridLocale(en,lang))
  loadedGridLanguages.add(lang)
 }
 api.setLocale(locale)
}
applyGridLanguage()
async function call(path='',method='GET',body){
 const r=await fetch('/api/sheets'+path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:JSON.stringify(body)})
 if(!r.ok) throw Error((await r.json().catch(()=>({}))).message||'Workbook request failed ('+r.status+')')
 if(r.status!==204)return r.json()
}
let listVersion=0
async function list(){
 const version=++listVersion
 const rows=await call()
 if(version!==listVersion)return
 files.replaceChildren(new Option(tr('New workbook'),''),...rows.map(row=>new Option(row.title,row.id)))
 files.value=revision?id:''
}
function clearChart(){
 chart?.destroy()
 chart=null
 el('chart').hidden=true
}
function setUndo(value){undo=value;el('undo').disabled=!value}
function open(row={}){
 setUndo(null)
 clearChart()
 if(book)api.disposeUnit(book.getId())
 id=row.id||crypto.randomUUID()
 revision=row.revision||0
 title.value=row.title||'Untitled'
 confirmedTitle=title.value
 files.value=revision?id:''
 book=api.createWorkbook(row.snapshot||{id,name:title.value})
 el('remove').disabled=!revision
 message('Save before switching tabs. CSV exports the active sheet.')
}
function action(key,fn,event='onclick'){
 el(key)[event]=async()=>{
 if(busy)return
 busy=true
 try{await fn()}catch(e){message(e.message)}
 finally{busy=false;files.value=revision?id:''}
 }
}
const discard=()=>confirm(tr('Replace the open workbook? Unsaved edits will be lost.'))
action('new',()=>{if(discard())open()})
action('files',async()=>{if(discard())open(files.value?await call('/'+files.value):{})},'onchange')
// Preview metadata only. Never change the document revision before an ACK.
async function updateMetadata(nextTitle,write){
 ++listVersion
 const options=Array.from(files.options)
 const previous=options.map(option=>option.cloneNode(true))
 const existing=options.find(option=>option.value===id)
 if(nextTitle===null){
  existing?.remove()
  message('Deleting workbook…')
 }else{
  if(existing)existing.text=nextTitle
  else files.add(new Option(nextTitle,id))
  files.value=id
  message('Saving workbook…')
 }
 files.disabled=true
 try{
  return await write()
 }catch(error){
  files.replaceChildren(...previous)
  throw error
 }finally{files.disabled=false}
}
action('save',async()=>{
 const name=title.value.trim()
 if(!name)throw Error('Enter a workbook title.')
 const snapshot=book.save(),oldRevision=revision,oldTitle=confirmedTitle
 const row=await updateMetadata(name,()=>call('/'+id,'PUT',{title:name,revision,snapshot}))
 revision=row.revision
 confirmedTitle=row.title
 setUndo(oldRevision===0?{kind:'create',id,revision}:oldTitle!==row.title?{kind:'rename',id,revision,title:oldTitle}:null)
 el('remove').disabled=false
 message('Updating workbook list…')
 try{await list();message('Saved revision {n}',revision)}catch{message('Saved revision {n}. Refresh to update the workbook list.',revision)}
})
action('remove',async()=>{
 if(!revision||!confirm(tr('Delete {title}? Undo is available for up to 24 hours.').replace('{title}',()=>title.value)))return
 const deleted={kind:'delete',id,revision:revision+1}
 await updateMetadata(null,()=>call('/'+id+'?revision='+revision,'DELETE'))
 open();setUndo(deleted)
 try{await list();message('Deleted. Undo available.')}catch{message('Deleted. Refresh to update the workbook list.')}
})
action('undo',async()=>{
 if(!undo)return
 const change=undo
 if(change.kind==='delete'){
  if(!discard())return
  const row=await call('/'+change.id+'/restore','POST',{revision:change.revision})
  open(row)
 }else if(change.id!==id||change.revision!==revision){
  throw Error('Workbook changed. Undo is no longer available.')
 }else if(change.kind==='create'){
  if(!confirm(tr('Undo creation of this workbook?')))return
  await updateMetadata(null,()=>call('/'+id+'?revision='+revision,'DELETE'))
  open()
 }else{
  const row=await updateMetadata(change.title,()=>call('/'+id+'/title','PATCH',{title:change.title,revision}))
  revision=row.revision;confirmedTitle=row.title;title.value=row.title
 }
 setUndo(null)
 try{await list();message('Workbook change undone.')}catch{message('Undone. Refresh to update the workbook list.')}
})
function download(data,ext){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data]))
 a.download=title.value+'.'+ext
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function rows(sheet){
 const cells=sheet.cellData||{}
 const data=[]
 for(const [r,columns] of Object.entries(cells)){
 for(const [c,cell] of Object.entries(columns||{})){
 if(!cell)continue
 if(+r>50000||+c>500||(+r+1)*(+c+1)>500000)throw Error('Export range too large')
 data[r]??=[]
 data[r][c]=cell.f?{formula:cell.f.slice(1),result:cell.v}:cell.v??cell.p?.body?.dataStream?.trimEnd()??''
 }}
 return Array.from(data,row=>row||[])
}
function active(){
 return rows(book.save().sheets[book.getActiveSheet().getSheetId()]).map(row=>row.map(x=>x?.formula?x.result:x))
}
action('csv',()=>download(Papa.unparse(active(),{escapeFormulae:true}),'csv'))
action('xlsx',async()=>{
 const out=new Excel.Workbook(),snap=book.save()
 for(const key of snap.sheetOrder){
 const sheet=snap.sheets[key]
 out.addWorksheet(sheet.name).addRows(rows(sheet))
 }
 out.calcProperties.fullCalcOnLoad=true
 download(await out.xlsx.writeBuffer(),'xlsx')
})
action('plot',()=>{
 if(chart)return clearChart()
 const data=active().filter(row=>row[0]!=null&&row[1]!=null&&Number.isFinite(Number(row[1]))).slice(0,100)
 if(!data.length)throw Error('Enter labels in A and numbers in B.')
 el('chart').hidden=false
 chart=new Chart(el('chart'),{type:'bar',data:{labels:data.map(r=>r[0]),datasets:[{label:'Column B',data:data.map(r=>Number(r[1])),backgroundColor:'#147c85'}]}})
})
action('upload',async()=>{
 const file=el('upload').files[0]
 el('upload').value=''
 if(!file||!discard())return
 if(file.size>2000000)throw Error('File exceeds 2 MB')
 const snapshot={id:crypto.randomUUID(),name:file.name,sheets:{},sheetOrder:[]}
 let count=0
 function add(name,values){
 const key=crypto.randomUUID(),cellData={}
 values.forEach((row,r)=>row.forEach((value,c)=>{
 if(value==null||value==='')return
 if(++count>50000||r>50000||c>500)throw Error('Import exceeds supported range')
 cellData[r]??={}
 cellData[r][c]=value.formula?{f:'='+value.formula}: {v:value instanceof Date?value.toISOString():typeof value==='object'?String(value.text??value.richText?.map(v=>v.text).join('')??''):value}
 }))
 snapshot.sheetOrder.push(key)
 snapshot.sheets[key]={id:key,name,cellData,rowCount:Math.max(1000,values.length),columnCount:Math.max(26,...values.map(r=>r?.length||0))}
 }
 if(/\.csv$/i.test(file.name)){
 const parsed=Papa.parse(await file.text(),{skipEmptyLines:true})
 if(parsed.errors.some(e=>e.type==='Quotes'))throw Error('Invalid CSV quoting')
 add('Sheet1',parsed.data)
 }else{
 const input=new Excel.Workbook()
 await input.xlsx.load(await file.arrayBuffer())
 input.eachSheet(sheet=>add(sheet.name,sheet.getSheetValues().slice(1).map(row=>row.slice(1))))
 }
 if(!snapshot.sheetOrder.length||JSON.stringify(snapshot).length>1900000)throw Error('Invalid or oversized workbook')
 open({title:file.name,snapshot})
},'onchange')
open()
const requested=new URLSearchParams(location.search).get('workbook')
;(async()=>{
 await list()
 if(requested&&/^[a-f0-9-]{36}$/i.test(requested))open(await call('/'+requested))
})().catch(e=>message(e.message))
window.addEventListener('keydown',event=>{
 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&parent!==window){
  event.preventDefault()
  parent.postMessage({type:'bb-command-palette'},location.origin)
 }
})
