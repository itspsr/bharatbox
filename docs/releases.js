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
   status.textContent=os==='iOS'?'Unsigned developer archive · App Store coming soon':os==='Android'?(release.assets.some(a=>a.name.endsWith('-debug.apk'))?'Debug build · test device only':'Android preview'):'Portable · Family Preview'
   for(const file of release.assets.filter(a=>regex.test(a.name))){
    if(!file.browser_download_url?.startsWith(base+'download/'))continue
    const a=document.createElement('a')
    a.href=file.browser_download_url
    a.textContent=file.name
    card.append(a)

   }
   const sums=release.assets.find(a=>a.name==='SHA256SUMS')
   if(sums?.browser_download_url?.startsWith(base+'download/')){
    const link=document.createElement('a')
    link.href=sums.browser_download_url
    link.textContent='SHA-256 · '+release.tag_name
    card.append(link)
   }
  }
 }catch{/* Static release link remains available offline. */}
})()
