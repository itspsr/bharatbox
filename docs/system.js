(()=>{
 const root=document.documentElement
 const system=matchMedia('(prefers-color-scheme: dark)')
 function apply(){
  let mode
  try{mode=localStorage.getItem('bb-theme')}catch{}
  root.dataset.mode=mode||(system.matches?'dark':'light')
  const toggle=document.querySelector('.theme')
  if(toggle){
   toggle.textContent=root.dataset.mode==='dark'?'☀':'☾'
   toggle.setAttribute('aria-pressed',String(root.dataset.mode==='dark'))
  }
 }
 apply()
 system.addEventListener('change',apply)
 addEventListener('storage',apply)
 addEventListener('DOMContentLoaded',()=>{
  apply()
  const toggle=document.querySelector('.theme')
  if(toggle)toggle.onclick=()=>{
   const next=root.dataset.mode==='dark'?'light':'dark'
   try{localStorage.setItem('bb-theme',next)}catch{}
   root.dataset.mode=next
   toggle.textContent=next==='dark'?'☀':'☾'
   toggle.setAttribute('aria-pressed',String(next==='dark'))
   document.querySelector('iframe')?.contentWindow?.postMessage({mode:next},location.origin)
  }
  const menu=document.querySelector('.top .menu')
  if(menu){
   const close=()=>menu.setAttribute('aria-expanded','false')
   menu.onclick=()=>menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded')!=='true'))
   document.addEventListener('click',e=>{if(!menu.contains(e.target))close()})
   document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){close();menu.focus()}})
   document.addEventListener('focusin',e=>{if(!e.target.closest('.top'))close()})
   const stars=document.querySelector('.star span')
   fetch('https://api.github.com/repos/itspsr/bharatbox',{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.json()).then(data=>{
    if(Number.isSafeInteger(data.stargazers_count))stars.textContent=data.stargazers_count.toLocaleString()
   }).catch(()=>{})
  }
  const commands=document.querySelector('#commands')
  if(commands){
   const initial=commands.textContent
   document.querySelectorAll('[data-install]').forEach(button=>button.onclick=()=>{
    document.querySelectorAll('[data-install]').forEach(b=>b.setAttribute('aria-pressed',String(button===b)))
    commands.textContent=button.dataset.install==='git'?initial:'docker compose up -d --build --wait'
   })
  }
 })
})()
