// Only show files returned by the official release, including prereleases.
(async()=>{
 const list=document.querySelector('#packages')
 if(!list)return
 const ua=navigator.userAgent
 const system=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':''
 const platforms={Android:/\.apk$/,Windows:/\.exe$|windows.*zip$/,macOS:/\.dmg$/,Linux:/linux.*zip$|\.deb$|\.AppImage$/,iOS:/xcarchive.zip$|\.ipa$/}
 const base='https://github.com/itspsr/bharatbox/releases/'
 const entries={}
 for(const os of Object.keys(platforms)){
  const card=document.createElement('article')
  const title=document.createElement('h3')
  title.textContent=os+(os===system?' · Your device':'')
  if(os===system)card.classList.add('preferred')
  const status=document.createElement('p')
  status.textContent=os==='iOS'?'App Store · Coming soon':'Check release files below'
  entries[os]={card,status}
  card.append(title,status);list.append(card)
 }
 try{
  const response=await fetch('https://api.github.com/repos/itspsr/bharatbox/releases?per_page=15',{referrerPolicy:'no-referrer'})
  if(!response.ok)return
  const releases=await response.json()
  for(const [os,regex] of Object.entries(platforms)){
   const release=releases.find(r=>!r.draft&&r.assets.some(a=>regex.test(a.name)))
   if(!release)continue
   const {card,status}=entries[os]
   status.textContent=os==='iOS'?'Unsigned developer archive · App Store coming soon':os==='Android'?'Beta · check signing before installing':'Portable photo inbox only · unsigned'
   for(const file of release.assets.filter(a=>regex.test(a.name)||a.name==='SHA256SUMS')){
    if(!file.browser_download_url?.startsWith(base+'download/'))continue
    const a=document.createElement('a')
    a.href=file.browser_download_url
    a.textContent=file.name
    card.append(a)
    if(file.digest?.startsWith('sha256:')){
     const small=document.createElement('small')
     small.textContent=file.digest
     card.append(small)
    }
   }
  }
 }catch{/* Static release link remains available offline. */}
})()
