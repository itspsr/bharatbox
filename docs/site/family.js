(()=>{
 const root=document.documentElement
 const select=document.querySelector('#language')
 const theme=document.querySelector('.theme')
 const remember=(key,value)=>{try{localStorage.setItem(key,value)}catch{/* storage optional */}}
 const choice=()=>{try{return localStorage.getItem('bb-language')}catch{return null}}
 const base=new URL(root.dataset.base,location.href)
 const go=lang=>{
  const url=new URL(lang==='en'?'./':lang==='hi'?'hi/':'hinglish/',base)
  url.hash=location.hash
  location.assign(url)
 }
 select.onchange=()=>{remember('bb-language',select.value);go(select.value)}
 const saved=choice()
 if(root.lang==='en'&&['hi','hi-Latn'].includes(saved)&&!location.search&&!location.hash){
  const resume=document.querySelector('#resume')
  resume.hidden=false
  resume.textContent=saved==='hi'?'हिन्दी में पढ़ें':'Hinglish mein padhein'
  resume.onclick=()=>go(saved)
 }
 const setMode=mode=>{root.dataset.mode=mode;theme.textContent=mode==='dark'?'☀':'☾';theme.setAttribute('aria-pressed',String(mode==='dark'))}
 let mode
 try{mode=localStorage.getItem('bb-theme')}catch{/* storage optional */}
 setMode(mode|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))
 theme.onclick=()=>{setMode(root.dataset.mode==='light'?'dark':'light');remember('bb-theme',root.dataset.mode)}
 const slides=document.querySelectorAll('.stage>*')
 const buttons=document.querySelectorAll('.controls button')
 buttons.forEach((btn,i)=>btn.onclick=()=>{
  slides.forEach((slide,j)=>{slide.hidden=i!==j;if(i!==j&&slide.pause)slide.pause()})
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 })
 const os=/Android/.test(navigator.userAgent)?'Android':/iPhone|iPad/.test(navigator.userAgent)?'iOS':/Windows/.test(navigator.userAgent)?'Windows':/Macintosh/.test(navigator.userAgent)?'macOS':/Linux/.test(navigator.userAgent)?'Linux':''
 if(os)document.querySelector('#platform').textContent=' · '+os
 if(matchMedia('(prefers-reduced-motion: no-preference) and (min-width: 981px) and (pointer: fine)').matches){
  const art=document.querySelector('.art')
  art.onpointermove=e=>{
   const bounds=art.getBoundingClientRect()
   art.style.setProperty('--rx',((e.clientX-bounds.left)/bounds.width-.5)*10+'deg')
   art.style.setProperty('--ry',((e.clientY-bounds.top)/bounds.height-.5)*-8+'deg')
  }
  art.onpointerleave=()=>art.removeAttribute('style')
  const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('reveal');observer.unobserve(e.target)}}))
  document.querySelectorAll('article').forEach(card=>observer.observe(card))
 }
})()

// Only a published, recognized channel may change the static beta fallback.
async function releaseLinks(){
 const root=document.documentElement
 const config=new URL('site/release-config.json',new URL(root.dataset.base,location.href))
 const response=await fetch(config)
 if(!response.ok)return
 const {channel,tag}=await response.json()
 if(!((channel==='rc'&&tag==='v3.0.0-rc1')||(channel==='stable'&&tag==='v3.0.0')))return
 const title=channel==='rc'?'Release Candidate':'Stable'
 const url='https://github.com/itspsr/bharatbox/releases/'
 document.querySelector('.status').textContent=tag+' · '+title
 const downloads=document.querySelector('#downloads')
 downloads.querySelector('.label').firstChild.textContent='BharatBox '+tag+' · '+title
 downloads.querySelector('p').textContent=title+' · '+tag
 downloads.querySelector('a.btn').href=url+'tag/'+tag
}
releaseLinks().catch(()=>{})

// Keep the navigation keyboard-accessible when the header collapses.
;(()=>{
 const button=document.querySelector('.navtoggle')
 if(!button)return
 const nav=button.closest('nav')
 const close=()=>button.setAttribute('aria-expanded','false')
 button.addEventListener('click',()=>{
  button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'))
 })
 document.addEventListener('click',event=>{
  if(!button.contains(event.target))close()
 })
 nav.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&button.getAttribute('aria-expanded')==='true'){
   close()
   button.focus()
  }
 })
 nav.addEventListener('focusout',event=>{
  if(event.relatedTarget && !nav.contains(event.relatedTarget))close()
 })
 matchMedia('(max-width:1180px)').addEventListener('change',close)
 const reveal=()=>{
  const target=document.getElementById(location.hash.slice(1))
  if(target?.id==='downloads'){
   const heading=target.querySelector('h2')
   if(heading){
    heading.tabIndex=-1
    heading.focus({preventScroll:true})
   }
  }
  if(target?.matches('details.device')){
   target.open=true
   target.scrollIntoView({block:'start'})
  }
 }
 window.addEventListener('hashchange',reveal)
 window.addEventListener('pageshow',()=>{if(location.hash==='#downloads')requestAnimationFrame(reveal)})
 reveal()
 for(const device of document.querySelectorAll('.device')){
  device.addEventListener('toggle',()=>{
   if(device.open&&device.getBoundingClientRect().top<0)device.scrollIntoView({block:'start'})
  })
 }
})()
