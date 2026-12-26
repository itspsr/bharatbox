/* global BB_TOOLS, BB_LIVE */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs')
const path = require('node:path')
const {createHash,randomBytes} = require('node:crypto')
const migrate=require('./migrate.cjs')
const {readiness}=require('./health.cjs')
const {storageGuard,verifyVolume,verifiedFile,hashFile,writeChunk,flushDirectory}=require('./storage.cjs')
const {createServer} = require('node:http')
const QR = require('qrcode')
const {spawn} = require('node:child_process')
const root = process.env.BB_DATA || path.join(require('node:sea').isSea() ? path.dirname(process.execPath) : process.cwd(),'bharatbox_data')
// Tray-launched servers must never initialize a fallback directory after a drive
// disappears. Check the enrolled marker before even creating the data path.
let storage
try{
 verifyVolume(root,process.env.BB_VOLUME_MARKER)
 fs.mkdirSync(root,{recursive:true,mode:0o700})
 storage=storageGuard(root,process.env.BB_VOLUME_MARKER)
 storage.check()
}catch{
 console.error('BB_STORAGE: Original enrolled storage is unavailable. Reconnect it before starting.')
 process.exit(1)
}
if(process.argv.includes('--dry-run')){
 console.log(JSON.stringify(migrate(root,{dry:true})))
 process.exit(0)
}
let db
try{
 db=migrate(root)
 const issue=readiness(db,root,true)
 if(issue){
  db.close()
  console.error(issue+(issue==='BB_LOW_SPACE'?': Free up space on this drive.':': Check folder access.'))
  process.exit(1)
 }
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
}catch{
 console.error('BB_STORAGE: Startup stopped. Keep the original folder and check the database and free space.')
 process.exit(1)
}
const token = () => randomBytes(24).toString('hex')
const admin = token()
const fileKey = hash => require('node:crypto').createHmac('sha256',admin).update(hash).digest('hex')
const jobs = new Map()
const resumeAge=7*86400000
const transientAge=3600000
const port = Number(process.env.BB_PORT || 8754)
const local = 'http://127.0.0.1:'+port
const network=require('./network.cjs')
const addresses=()=>network.addresses(require('node:os').networkInterfaces())
let admit=network.admission()
let guest, expires=0, lan
const remote=/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/.test(process.env.BB_SHEET_ORIGIN||'')?process.env.BB_SHEET_ORIGIN:null
const invite={active:null}
const liveGrid='<button id="undo">Undo</button> <button id="redo">Redo</button><div id="live" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr))"></div>'
const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BharatBox · Photo Drop</title><style>
body{margin:auto;max-width:900px;padding:5vw;background:#f4faf7;color:#0b392f;font:17px/1.5 system-ui}
section{background:white;border:1px solid #cedeD7;border-radius:20px;padding:24px;margin:20px 0}h1{line-height:1.1;font-size:clamp(32px,5vw,60px);letter-spacing:-.045em}
button,input{font:inherit;padding:12px;max-width:100%;box-sizing:border-box;border-radius:12px;border:1px solid #789789}button{background:#0b392f;color:white;cursor:pointer}
#list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:16px}a{overflow-wrap:anywhere;color:inherit}img{width:100%;max-width:320px;aspect-ratio:1;object-fit:cover;border-radius:12px}progress{accent-color:#147453;width:100%}details{padding:16px 0;border-bottom:1px solid #daebe2}summary{font-weight:bold;cursor:pointer}textarea{width:100%;box-sizing:border-box;font:inherit;padding:12px}#sheet{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}#sheet input{min-width:0}input,button{margin:3px 0}button:hover{background:#145744}#code img{object-fit:contain}body{overflow-wrap:anywhere}#live input,button{min-width:0;max-width:100%}#lang{padding:8px;border-radius:10px}#review figure{margin:12px 0}#review img{object-fit:contain}#list a{padding:10px;background:#eff7f4;border-radius:12px}button:focus-visible{outline:3px solid #f49a30}</style>
<b>◈ BharatBox · 3.1 Smart Family Cloud Beta</b>
<select id="lang" aria-label="Language"><option>हिन्दी</option><option selected>English</option><option>தமிழ்</option><option>తెలుగు</option><option>मराठी</option><option>বাংলা</option><option>ગુજરાતી</option><option>Hinglish</option></select><h1 id="title">Photo Drop</h1><div id="health"></div>
<section id="host" hidden>${process.env.BB_PI==='1'?'<details open id="piWelcome"><summary>First time on Pi?</summary><ol><li>Set up your Pi desktop and connect both devices to the same Wi-Fi.</li><li>Select Show QR. Open BharatBox on your phone and choose Scan server QR.</li><li>Send one photo. Open it in Drive on the Pi, then stop sharing.</li></ol></details>':''}<b>1 · Connect a phone</b><p>2 · On your home Wi-Fi, choose Scan server QR in the phone app. Only share this ten-minute invitation with the intended sender.</p>
<select id="network" aria-label="Wi-Fi address"><option value="">Wi-Fi / Hotspot</option></select> <button id="pair">QR dikhao</button> <button id="stop">Sharing band karo</button><div id="code"></div>
<details><summary id="router">Router nahi hai?</summary><ol><li>Turn on your phone hotspot.</li><li>Connect the laptop to the hotspot.</li><li>Create a QR and scan it with BharatBox. Send a sample photo first.</li></ol><button id="hotspot">Hotspot QR</button><p>Some hotspots isolate devices. Try a private router if pairing fails.</p></details></section>
<section><h2>3 · Photos bhejo</h2>Original quality · 1 GB each<p><input aria-label="Photos" id="files" type="file" multiple ></p>
<button id="send">Backup shuru karo</button><progress id="bar" value="0"></progress><output id="status" aria-live="polite"></output></section>
<section id="library" hidden><h2>Drive · Photos</h2><button id="wa">WhatsApp media</button> <button id="all">Sab dekho</button><button id="checkphotos">Review · Beta</button><button id="trash">Trash</button><p>Latest 200 files · Photo dekhkar decide karo. Trash se restore kar sakte ho. Disk space free nahi hoga.</p><div id="review"></div><input type="search" id="query" placeholder="Goa trip 2025" aria-label="Naam se dhoondo"><p id="count"></p><div id="list"></div></section>
<section id="desk" hidden><h2 id="workspace">Family workspace</h2>
<details><summary id="notesLabel">Notes</summary><textarea maxlength="60000" id="notes" rows="6" aria-label="Family note"></textarea></details>
<details><summary><span id="taskLabel">Reminders</span> <span id="due"></span></summary><input id="task" placeholder="Renew insurance" aria-label="Reminder"><input type="datetime-local" aria-label="Due" id="when"></details>
<details><summary>Sheets</summary><p id="sheetLabel">Household budget</p><div id="sheet"></div><output id="total"></output></details>
<details><summary>Live Sheets · Beta</summary><p>Open two tabs to work together. Keep them open while offline. <output id="presence"></output></p>${liveGrid}<p><button id="history">Pichhle badlav</button><button id="checkpoint">Naam dekar rakho</button><select aria-label="Pichhle badlav" id="versions"></select><button id="restoreSheet">Wapas lao</button> Yellow cells show other editors.</p>${remote?'<button id="invite">10 min editor QR</button> <button id="revoke">Access band karo</button><div id="inviteCode"></div>':''}</details>
<button id="save">Save workspace</button> <output id="saved"></output>
<details><summary>Vault · 4 GiB beta</summary><p>Keep the recovery file offline. Select it to encrypt or recover. Download a saved .bbvault from Drive before opening it. Large files may need over 500 MiB of memory and twice the file size in free space.</p>
<button id="recover">Create recovery file</button><p><label>Recovery file <input type="file" id="backup"></label></p>
<label>Document <input type="file" id="private"></label><p><label>Passphrase (12+ characters) <input type="password" id="pass" autocomplete="off"></label></p>
<button id="lock">Encrypt and save</button><button id="unlock">Decrypt copy</button> <output id="state"></output></details></section>
<script>
const el=id=>document.getElementById(id), key=location.hash.slice(1)
const labels=[
 ['Photos bhejo','Backup shuru karo','QR dikhao'],
 ['Send photos','Start backup','Show QR'],
 ['படங்களை அனுப்பு','காப்பெடுக்கத் தொடங்கு','QR காட்டு'],
 ['ఫోటోలు పంపండి','బ్యాకప్ ప్రారంభించండి','QR చూపించు'],
 ['फोटो पाठवा','बॅकअप सुरू करा','QR दाखवा'],
 ['ছবি পাঠান','ব্যাকআপ শুরু করুন','QR দেখান'],
 ['ફોટા મોકલો','બેકઅપ શરૂ કરો','QR બતાવો'],
 ['Photos bhejo','Backup shuru karo','QR dikhao']
]
const words=${JSON.stringify(require('./locale.json'))}
const locales=['hi-IN','en-IN','ta-IN','te-IN','mr-IN','bn-IN','gu-IN','hi-Latn']
let visible=0
function localCount(){
 const i=el('lang').selectedIndex,loc=locales[i]
 const form=new Intl.PluralRules(loc).select(visible)
 el('count').textContent=new Intl.NumberFormat(loc).format(visible)+' '+(words[form]||words.other)[i]+' · '+new Intl.DateTimeFormat(loc,{dateStyle:'medium'}).format(new Date())
}
function language(){
 const index=el('lang').selectedIndex
 document.documentElement.lang=locales[index]
 for(const [id,list] of Object.entries(words))if(el(id))el(id).textContent=list[index]
 localCount()
 const [heading,send,pair]=labels[el('lang').selectedIndex]
 document.querySelector('h2').textContent=heading
 el('send').textContent=send
 el('pair').textContent=pair
}
el('lang').onchange=()=>{language();try{localStorage.setItem('bbLocale',document.documentElement.lang)}catch{}}
try{el('lang').selectedIndex=locales.includes(localStorage.getItem("bbLocale"))?locales.indexOf(localStorage.getItem("bbLocale")):1}catch{}
if(location.hostname==='127.0.0.1')language()
async function api(url,body,offset=0){
 const r=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,'X-Offset':String(offset)},body})
 if(!r.ok)throw Error('Connection ya jagah check karo. QR expire hua ho toh phir scan karo.')
 return r.json()
}
let whatsapp=false
el('wa').onclick=()=>{whatsapp=true;refresh().catch(report)}
el('all').onclick=()=>{whatsapp=false;refresh().catch(report)}
async function refresh(){
 const data=await api('/photos?q='+encodeURIComponent(el('query').value))
 el('host').hidden=el('library').hidden=false
 el('title').textContent=words.title[el('lang').selectedIndex]
 el('health').textContent=data.free+' GB khaali · '+data.minutes+' min online'
 if(whatsapp)data.photos=data.photos.filter(x=>/whatsapp|[-_]wa[0-9]+/i.test(x.name))
 visible=data.photos.length;localCount()
 el('list').replaceChildren()
 for(const item of data.photos){
  const a=document.createElement('a');a.textContent=item.name;a.download=item.name
  a.href='/file/'+item.hash+'?k='+item.key
  if(/\\.(jpg|jpeg|png|webp)$/i.test(item.name)){
   const img=new Image();img.loading='lazy';img.src=a.href;img.alt='';a.prepend(img)
  }
  el('list').append(a)
 }
}
el('hotspot').onclick=()=>el('pair').click()
if(el('invite')){
 el('invite').onclick=async()=>{
  if(!confirm('QR wala member sheet badal sakta hai. Sirf apni family ke saath share karo.'))return
  const img=new Image()
  img.alt='Sheet editor QR'
  img.src=(await api('/invite','go')).qr
  el('inviteCode').replaceChildren(img)
 }
 el('revoke').onclick=async()=>{await api('/revoke','go');el('inviteCode').replaceChildren()}
}
const report=e=>el('status').textContent=e.message
if(location.hostname==='127.0.0.1')refresh().catch(report)
el('query').onchange=()=>refresh().catch(report)
api('/networks').then(list=>{for(const ip of list)el('network').add(new Option(ip,ip))}).catch(()=>{})
el('pair').onclick=async()=>{try{const img=new Image();img.alt='Upload QR';img.src=(await api('/pair?ip='+encodeURIComponent(el('network').value),'go')).qr;el('code').replaceChildren(img)}catch(e){report(e)}}
el('stop').onclick=async()=>{await api('/stop','go');el('code').replaceChildren()}
let pending
el('files').onchange=()=>pending=null
el('send').onclick=async()=>{
 const btn=el('send');btn.disabled=el('files').disabled=true
 try{
  for(const f of el('files').files){
   if(pending && pending.file!==f)continue
   if(!pending||pending.file!==f)pending={file:f,id:(await api('/new',JSON.stringify({name:f.name,size:f.size}))).id}
   let result=await api('/part/'+pending.id)
   while(result.offset<f.size){
    result=await api('/part/'+pending.id,f.slice(result.offset,result.offset+2097152),result.offset)
    el('bar').value=result.offset/f.size
   }
   el('status').textContent=f.name+(result.duplicate?' · Pehle se saved':' · Saved')
   pending=null
  }
  if(!el('library').hidden)await refresh()
 }catch(e){report(e);btn.textContent='Retry'}finally{btn.disabled=el('files').disabled=false}
}
${typeof BB_TOOLS==='string'?BB_TOOLS:''}
</script></html>`
const busy = new Set()
function cleanParts(){
 if(!storage.available())return
 const now=Date.now()
 const pending=db.prepare('SELECT id,updated FROM pending').all()
 const retained=new Set(pending.filter(row=>now-row.updated<=resumeAge||busy.has(row.id)).map(row=>row.id))
 for(const entry of fs.readdirSync(root,{withFileTypes:true})){
  if(!entry.isFile()||!/^([a-f0-9]{48})[.]part$/.test(entry.name))continue
  const id=entry.name.slice(0,48),file=path.join(root,entry.name)
  if(!retained.has(id)&&!busy.has(id)&&fs.statSync(file).mtimeMs<now-transientAge){
   storage.check();fs.rmSync(file,{force:true})
  }
 }
 for(const row of pending)if(!retained.has(row.id)){
  storage.check();db.prepare('DELETE FROM pending WHERE id=?').run(row.id)
 }
 for(const [id,j] of jobs)if(!busy.has(id)&&now-j.updated>transientAge)jobs.delete(id)
}
// A completed job does not consume a transfer slot. Retain only a bounded
// number of recent receipts for response-loss retries within this session.
function pruneReceipts(){
 const completed=[...jobs].filter(([,j])=>j.finished)
 for(const [id] of completed.slice(0,Math.max(0,completed.length-500)))jobs.delete(id)
}
setInterval(()=>{try{cleanParts()}catch{console.error('BB_STORAGE: Backup cleanup postponed.')}},60000).unref()
cleanParts()
function commitUpload(job,id,hash){
 storage.check()
 const dest=path.join(root,hash),part=job.file
 const existing=fs.lstatSync(dest,{throwIfNoEntry:false})
 job.duplicate=Boolean(existing)
 if(existing){
  // Never discard a good incoming file because an old object with the same
  // hash-shaped name is corrupt, truncated, or a link.
  if(!verifiedFile(dest,job.size,hash))return false
 }else{
  // A hash-verified part has already been flushed. Keep its pending record
  // until the SQLite transaction commits, so a restart can finish the index.
  if(!verifiedFile(part,job.size,hash))return false
  storage.check();fs.renameSync(part,dest)
 }
 storage.check();flushDirectory(root)
 storage.check()
 db.exec('BEGIN IMMEDIATE')
 try{
  if(db.prepare('INSERT OR IGNORE INTO photos VALUES(?,?,?,?)').run(hash,job.name,job.size,Date.now()).changes)
   db.prepare('INSERT INTO search VALUES(?,?)').run(job.name,hash)
  db.prepare('DELETE FROM pending WHERE id=?').run(id)
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 if(existing&&fs.existsSync(part)){
  storage.check();fs.unlinkSync(part)
 }
 job.finished=true
 return true
}
async function handle(req,res){
 const url=new URL(req.url,local)
 let p=url.pathname
 const isLocal=!req.socket.encrypted && req.socket.localAddress==='127.0.0.1' && req.headers.host==='127.0.0.1:'+port
 const owner=isLocal && req.headers.authorization==='Bearer '+admin
 const json=x=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(x))}
 const fail=n=>{res.statusCode=n;res.end()}
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://127.0.0.1:"+port+"")
 if(remote&&req.headers.host===remote.slice(8)){
  if(p!=='/shared'||req.method!=='GET')return fail(404)
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src wss://"+remote.slice(8))
  return res.end('<!doctype html><meta name="viewport" content="width=device-width"><style>body{font:18px system-ui;margin:5%;color:#06352a}input,button{min-width:0;padding:12px}</style><h1>Family Sheet</h1><p id="presence"></p>'+liveGrid+'<script>'+BB_LIVE+'</script>')
 }
 if(owner&&remote&&req.method==='POST'&&(p==='/invite'||p==='/revoke')){
  invite.active=null
  revoke()
  if(p==='/revoke')return json({})
  const access=token()
  invite.active=access
  setTimeout(()=>{if(invite.active===access){invite.active=null;revoke()}},600000).unref()
  return json({qr:await QR.toDataURL(remote+'/shared#'+access,{width:320})})
 }
 if(p==='/api/health'||p==='/health'){
  const issue=storage.available()?readiness(db,root):'BB_STORAGE'
  if(issue){res.statusCode=503;return json({ok:false,code:issue})}
  return json({ok:true})
 }
 if(p==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(page)}
 if(!storage.available())return fail(503)
 const api=p.startsWith('/api/drive/')
 if(api&&!owner)return fail(401)
 const part=api&&p.match(/^\/api\/drive\/uploads\/([a-f0-9]{48})\/parts\/([1-9][0-9]*)$/)
 const finish=api&&p.match(/^\/api\/drive\/uploads\/([a-f0-9]{48})\/complete$/)
 const action=api&&p.match(/^\/api\/drive\/items\/([a-f0-9]{64})\/(trash|restore)$/)
 if(api){
  if(action&&req.method==='POST')p='/'+action[2]+'/'+action[1]
  else if(p==='/api/drive/trash'&&req.method==='GET')p='/trash'
  else
  if(p==='/api/drive/uploads')p='/new'
  else if(part||finish)p='/part/'+(part||finish)[1]
  else if(p==='/api/drive/search'||p==='/api/drive/items')p='/photos'
  else if(p.startsWith('/api/drive/files/'))p='/file/'+p.slice('/api/drive/files/'.length)
  else return fail(404)
 }
 if(isLocal && p.startsWith('/file/')){
  const hash=p.slice(6)
  if(db.prepare('SELECT 1 FROM trash WHERE hash=?').get(hash))return fail(404)
  if(!owner&&url.searchParams.get('k')!==fileKey(hash))return fail(403)
  const row=db.prepare('SELECT name FROM photos WHERE hash=?').get(hash)
  if(!row||!/^\w{64}$/.test(hash))return fail(404)
  res.setHeader('Content-Disposition','attachment')
  res.setHeader('Content-Type',({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4'})[row.name.split('.').pop().toLowerCase()]||'application/octet-stream')
  return fs.createReadStream(path.join(root,hash)).on('error',()=>res.destroy()).pipe(res)
 }
 if(!owner){
  if(!req.socket.encrypted||req.socket.localAddress!==lan?.address()?.address||!guest||Date.now()>=expires)return fail(403)
  const decision=admit(req.socket.remoteAddress,req.headers.authorization==='Bearer '+guest,Date.now())
  if(decision!==200)return fail(decision)
 }

 if(owner && p==='/desk' && req.method==='GET'){
  const record=db.prepare('SELECT revision,data FROM desk WHERE id=1').get()
  return json(record?{...JSON.parse(record.data),revision:record.revision}:{revision:0})
 }
 if(owner && (p==='/photos'||p==='/trash')){

  const q=url.searchParams.get('q')?.slice(0,120).match(/[\p{L}\p{M}\d]+/gu)?.filter(x=>!['ka','ki','ke','का','की','के'].includes(x.toLowerCase()))?.map(x=>'"'+x+'"*').join(' AND ')
  const photos=p==='/trash'?db.prepare('SELECT photos.* FROM photos JOIN trash USING(hash) ORDER BY added DESC LIMIT 200').all():q?db.prepare('SELECT photos.* FROM search JOIN photos ON photos.hash=search.hash WHERE photos.hash NOT IN (SELECT hash FROM trash) AND search MATCH ? ORDER BY bm25(search),photos.added DESC LIMIT 200').all(q):db.prepare('SELECT * FROM photos WHERE hash NOT IN (SELECT hash FROM trash) ORDER BY added DESC LIMIT 200').all()
  if(api&&p==='/trash')return json(photos.map(x=>({id:x.hash,name:x.name,bytes:String(x.size),kind:'file'})))
  if(api)return json({items:photos.map(x=>({id:x.hash,name:x.name,bytes:String(x.size),kind:'file'}))})
  const s=fs.statfsSync(root)
  return json({photos:photos.map(x=>({...x,key:fileKey(x.hash)})),free:(s.bavail*s.bsize/1e9).toFixed(1),minutes:Math.floor(process.uptime()/60)})
 }
 if(owner&&p==='/networks')return json(addresses())
 if(owner && req.method==='POST' && (p==='/pair'||p==='/stop')){
  guest=null
  if(lan){lan.close();lan.closeAllConnections();lan=null}
  if(p==='/stop')return json({})
  const available=addresses()
  const ip=url.searchParams.get('ip')||available[0]
  if(!available.includes(ip))return fail(409)
  const pair=await require('selfsigned').generate([{name:'commonName',value:'BharatBox'}],{keySize:2048,algorithm:'sha256'})
  const fingerprint=new (require('node:crypto').X509Certificate)(pair.cert).fingerprint256.replaceAll(':','').toLowerCase()
  const link=require('node:https').createServer({key:pair.private,cert:pair.cert,minVersion:'TLSv1.2'},route)
  await new Promise((resolve,reject)=>link.once('error',reject).listen(port,ip,resolve))
  admit=network.admission();lan=link; guest=token();expires=Date.now()+600000
  setTimeout(()=>{if(lan===link){guest=null;link.close();link.closeAllConnections();lan=null}},600000).unref()
  return json({qr:await QR.toDataURL('bbdrop:v1:'+ip+':'+port+':'+fingerprint+':'+guest,{width:320})})
 }
 const id=p.slice(6), job=jobs.get(id)
 if(p.startsWith('/part/')&&job&&job.key===req.headers.authorization&&req.method==='GET')return json({offset:job.offset,duplicate:job.duplicate})
 if(req.method!==(part?'PUT':'POST')||Number(req.headers['content-length'])>2097152)return fail(400)
 let n=0;const chunks=[]
 for await(const chunk of req){n+=chunk.length;if(n>2097152)return fail(413);chunks.push(chunk)}
 const buf=Buffer.concat(chunks)
 if(!storage.available())return fail(503)
 if(owner&&/^\/(trash|restore)\/[0-9a-f]{64}$/.test(p)){
  const hash=p.split('/')[2]
  const row=db.prepare('SELECT name FROM photos WHERE hash=?').get(hash)
  if(!row||!api&&!/[.](jpe?g|png|webp)$/i.test(row.name))return fail(404)
  db.prepare(p.startsWith('/trash/')?'INSERT OR IGNORE INTO trash VALUES(?)':'DELETE FROM trash WHERE hash=?').run(hash)
  if(api&&action[2]==='trash')return fail(204)
  return json(api?{id:hash,name:row.name,kind:'file'}:{})
 }
 if(owner&&p==='/desk'){
  const data=JSON.parse(buf)
  if(!Array.isArray(data.cells)||data.cells.length!==24||buf.length>400000)return fail(400)
  const old=db.prepare('SELECT revision FROM desk WHERE id=1').get()?.revision||0
  if(old!==data.revision)return fail(409)
  db.prepare('INSERT OR REPLACE INTO desk VALUES(1,?,?)').run(old+1,buf.toString())
  return json({revision:old+1})
 }
 if(p==='/new'){
  const data=JSON.parse(buf)
  if(api&&(data.parent||data.fileId||data.resume))return fail(400)
  const {name,sha,resume}=data,size=api?data.bytes:data.size
  if(typeof name!=='string'||name.length>200||!name||/[\x00-\x1f/\\]/.test(name)||(!owner&&!/^.+\.(jpe?g|png|webp|mp4)$/i.test(name))||!Number.isSafeInteger(size)||size<1||size>(owner&&name.endsWith(".bbvault")?4295000000:1e9)||(!resume&&[...jobs.values()].filter(j=>!j.finished).length>=500))return fail(400)
  if(sha!==undefined&&(typeof sha!=='string'||!/^[a-f0-9]{64}$/.test(sha)))return fail(400)
  if(resume!==undefined&&(!sha||typeof resume!=='string'||!/^[a-f0-9]{48}$/.test(resume)))return fail(400)
  const id=resume||token(),file=path.join(root,id+'.part')
  const digest=createHash('sha256')
  let offset=0
  if(resume){
   const row=db.prepare('SELECT * FROM pending WHERE id=?').get(id)
   if(!row||row.name!==name||row.size!==size||row.sha!==sha||busy.has(id)||Date.now()-row.updated>resumeAge)return fail(409)
   busy.add(id)
   try{
    if(fs.lstatSync(file,{throwIfNoEntry:false})){
     offset=hashFile(file,digest)
     if(offset>size)return fail(409)
    }else if(fs.lstatSync(path.join(root,sha),{throwIfNoEntry:false})){
     // Power loss may occur between file rename and database commit.
     if(!verifiedFile(path.join(root,sha),size,sha))return fail(409)
     const recovered={file,size,name}
     if(!commitUpload(recovered,id,sha))return fail(409)
     jobs.set(id,{...recovered,key:req.headers.authorization,offset:size,finished:true,updated:Date.now()})
     pruneReceipts()
     return json({id,partBytes:2097152})
    }
    if(offset===size){
     if(digest.digest('hex')!==sha)return fail(422)
     const recovered={file,size,name}
     if(!commitUpload(recovered,id,sha))return fail(409)
     jobs.set(id,{...recovered,key:req.headers.authorization,offset:size,finished:true,updated:Date.now()})
     pruneReceipts()
     return json({id,partBytes:2097152})
    }
   }finally{busy.delete(id)}
  }
  storage.check()
  if(sha)db.prepare('INSERT OR REPLACE INTO pending VALUES(?,?,?,?,?)').run(id,name,size,sha,Date.now())
  jobs.set(id,{api,updated:Date.now(),name,size,sha,key:req.headers.authorization,offset,digest,file})
  if(api)res.statusCode=201
  return json({id,partBytes:2097152})
 }
 if(api){
  if(!job?.api||job.key!==req.headers.authorization||busy.has(id))return fail(409)
  if(part){
   if(job.offset!==(Number(part[2])-1)*2097152||!n||n!==Math.min(2097152,job.size-job.offset))return fail(409)
   const disk=fs.statfsSync(root)
   if(disk.bavail*disk.bsize<n+100000000)return fail(507)
   storage.check()
   try{writeChunk(job.file,job.offset,buf)}catch(e){jobs.delete(id);throw e}
   job.digest.update(buf)
   job.offset+=n
   job.updated=Date.now()
   if(job.sha)db.prepare('UPDATE pending SET updated=? WHERE id=?').run(job.updated,id)
   return fail(204)
  }
  if(!finish||job.offset!==job.size||n)return fail(409)
  if(job.result)return json(job.result)
 }else if(job?.api)return fail(409)
 if(!api&&job && Number(req.headers['x-offset'])!==job.offset)return fail(409)
 if(!api&&(!p.startsWith('/part/')||!job||job.key!==req.headers.authorization||!n||job.offset+n>job.size||busy.has(id)))return fail(409)
 const disk=fs.statfsSync(root)
 if(disk.bavail*disk.bsize<n+100000000)return fail(507)
 busy.add(id)
 try{
  storage.check()
  if(!api){writeChunk(job.file,job.offset,buf);job.digest.update(buf)}
  if(job.offset+n===job.size){
   const hash=job.digest.digest('hex')
   if(job.sha&&job.sha!==hash){
    storage.check();fs.unlinkSync(job.file)
    db.prepare('DELETE FROM pending WHERE id=?').run(id)
    jobs.delete(id);return fail(422)
   }
   if(!commitUpload(job,id,hash)){jobs.delete(id);return fail(409)}
   if(api){res.statusCode=201;job.result={id:hash,name:job.name,bytes:String(job.size)};pruneReceipts();return json(job.result)}
  }
  if(job.sha)db.prepare('UPDATE pending SET updated=? WHERE id=?').run(Date.now(),id)
  job.updated=Date.now();job.offset+=n
  pruneReceipts()
  json({offset:job.offset,duplicate:job.duplicate})
 }catch(e){jobs.delete(id);throw e}finally{busy.delete(id)}
}
function route(req,res){handle(req,res).catch(()=>{res.statusCode=500;res.end()})}
const localServer=createServer(route)
const revoke=require('./live.cjs')(localServer,db,local,admin,remote,invite,storage.available)
localServer.listen(port,'127.0.0.1',()=>{
 const url=local+'/#'+admin
 if(process.env.BB_TEST==='1'&&process.env.BB_SMOKE==='1'){
  require('./contract.cjs')(local,{Authorization:'Bearer '+admin}).then(()=>process.exit(0),()=>process.exit(1))
  return
 }
 if(process.env.BB_TEST==='1')return process.send?.(url)
 const command=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open'
 spawn(command,[url],{stdio:'ignore'}).on('error',()=>console.error('Open a desktop session to start BharatBox.'))
 console.log('BharatBox Portable · Ctrl+C to stop')
})

if(process.env.BB_AGENT==='1'){
 let stopping=false
 const shutdown=()=>{
  if(stopping)return
  stopping=true
  guest=null
  if(lan){lan.close();lan.closeAllConnections()}
  localServer.close()
  localServer.closeAllConnections()
  const drain=setInterval(()=>{
   if(busy.size)return
   clearInterval(drain)
   try{
    storage.check()
    const result=db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()
    if(result.busy)throw Error('Busy')
    db.close()
    process.exit(0)
   }catch{process.exit(1)}
  },200)
 }
 process.stdin.setEncoding('utf8')
 process.stdin.on('data',line=>{if(line.trim()==='stop')shutdown()})
 process.stdin.on('end',shutdown)
}
