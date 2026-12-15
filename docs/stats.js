// Only public repository data. Hide incomplete counts.
(async()=>{
  const api='https://api.github.com/repos/itspsr/bharatbox'
  async function read(path){
    const response=await fetch(api+path,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
    if(!response.ok)throw Error()
    return response.json()
  }
  async function downloads(){
    let count=0
    for(let page=1;page<=10;page++){
      const releases=await read('/releases?per_page=100&page='+page)
      for(const release of releases)for(const asset of release.assets)
        if(/\.apk$/i.test(asset.name))count+=asset.download_count
      if(releases.length<100)return count
    }
    throw Error()
  }
  try {
    const stars=(await read('')).stargazers_count
    if(!Number.isSafeInteger(stars)||stars<50)return
    const count=await downloads()
    if(!Number.isSafeInteger(count)||count<1)return
    document.querySelector('#stars').textContent=stars.toLocaleString()
    document.querySelector('#downloads').textContent=count.toLocaleString()
    document.querySelector('#fresh').textContent='Source · GitHub'
    document.querySelector('.pulse').style.removeProperty('display')
  } catch { /* Leave stats hidden when GitHub is unavailable. */ }
})()
