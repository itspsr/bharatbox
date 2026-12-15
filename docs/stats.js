// Only public repository data. Keep a separate fallback for each count.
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
  const results=await Promise.allSettled([read('').then(r=>r.stargazers_count),downloads()])
  let valid=0
  results.forEach((r,i)=>{
    if(r.status==='fulfilled'&&Number.isSafeInteger(r.value)){
      document.getElementById(i?'downloads':'stars').textContent=r.value.toLocaleString()
      valid++
    }
  })
  document.getElementById('fresh').textContent=valid===2?'GitHub · checked '+new Date().toLocaleTimeString():'Some counts unavailable · see GitHub'
})()
