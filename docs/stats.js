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
      const items=await releases(page)
      for(const release of items)for(const asset of release.assets)
        if(/\.apk$/i.test(asset.name))count+=asset.download_count
      if(items.length<100)return count
    }
    throw Error()
  }
  function show(key,value){
    const target=document.querySelector('[data-count="'+key+'"]')
    if(target&&Number.isSafeInteger(value)&&value>=0)target.textContent=value.toLocaleString()
  }
  const pages=new Map()
  function releases(page){
    if(!pages.has(page))pages.set(page,read('/releases?per_page=100&page='+page))
    return pages.get(page)
  }
  async function total(key,load){
    let count=0
    for(let page=1;page<=10;page++){
      const list=await load(page)
      if(!Array.isArray(list))return
      count+=list.length
      if(list.length<100){show(key,count);return}
    }
  }
  try {
    const {stargazers_count:stars,forks_count:forks}=await read('')
    const footer=document.querySelector('#bbfoot')
    if(footer){
      show('stars',stars)
      show('forks',forks)
      const update=()=>Promise.allSettled([
        total('releases',releases),
        total('contributors',page=>read('/contributors?per_page=100&page='+page))
      ])
      if('IntersectionObserver' in window){
        const observer=new IntersectionObserver(entries=>{
          if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();update()}
        },{rootMargin:'500px'})
        observer.observe(footer)
      }else update()
    }
    if(!Number.isSafeInteger(stars)||stars<50)return
    const count=await downloads()
    if(!Number.isSafeInteger(count)||count<1)return
    document.querySelector('#stars').textContent=stars.toLocaleString()
    document.querySelector('#downloads').textContent=count.toLocaleString()
    document.querySelector('#fresh').textContent='Source · GitHub'
    document.querySelector('.pulse').style.removeProperty('display')
  } catch { /* Leave stats hidden when GitHub is unavailable. */ }
})()
