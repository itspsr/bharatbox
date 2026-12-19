const byId=id=>document.getElementById(id)
function checkHost(){
  const kind=byId('device').value, phone=kind==='linuxphone', android=kind==='android'
  const guide=byId('guide'), arch=byId('arch').value
  byId('requirements').hidden=android
  guide.href=android||phone?'phone.html':'server.html'
  guide.textContent=android||phone?'Read the phone research →':'Open server setup →'
  byId('result').textContent=android?'Stock Android supports the Pocket Server inbox in Beta 15. Full hosting needs a Docker host.':
    !arch?'Check the processor architecture first.':
    arch==='other'?'This preview targets ARM64 and x86-64. Choose another host.':
    !byId('docker').checked?'Start Docker and verify docker compose version.':
    !byId('disk').checked?'Plan persistent storage and an independent backup first.':
    !byId('port').checked?'Check whether localhost port 8080 is free.':
    phone?'Experimental Linux phone candidate. Run sh scripts/check-host.sh before a trial.':
    'Ready for a trial based on your answers. Test restart and recovery with sample files.'
}
byId('check').addEventListener('change',checkHost)
checkHost()
function preview(){
  byId('draft').value=[
    'Platform: '+byId('platform').value,'Environment: '+byId('environment').value,'Build / OS version: ___','Result: '+byId('outcome').value,
    ...(byId('platform').value==='Pocket Server'?['Both OS versions: ___','File size and exported checksum match: ___','Interrupted transfer and retry: ___']:[]),
    'Test and result: ___','Restart check: ___',
    byId('consent').checked?'Review quote: "___"\nI approve publishing this exact quote and my GitHub handle after verification.':'No website quotation permission.'
  ].join('\n')
  byId('copy').textContent='Copy report'
}
byId('report').addEventListener('change',e=>{if(e.target.id!=='draft')preview()})
preview()
byId('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(byId('draft').value);byId('copy').textContent='Copied'}
  catch{byId('draft').select();byId('copy').textContent='Selected for manual copy'}
}
const repo='https://github.com/itspsr/bharatbox'
async function read(path){
  const response=await fetch('https://api.github.com/repos/itspsr/bharatbox/'+path,
    {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  if(!response.ok) throw Error()
  return response.json()
}
async function refresh(){
  try{
    const commits=await read('commits?sha=main&per_page=3')
    const list=document.createDocumentFragment()
    for(const c of commits){
      if(!/^[0-9a-f]{40}$/.test(c.sha))continue
      const li=document.createElement('li'),a=document.createElement('a')
      a.href=repo+'/commit/'+c.sha
      a.textContent=c.commit.message.split('\n')[0].slice(0,110)
      li.append(a,' · '+c.commit.committer.date.slice(0,10))
      list.append(li)
    }
    if(list.childElementCount){
      byId('changes').replaceChildren(list)
      byId('sync').textContent='Latest main commits · checked '+new Date().toLocaleTimeString()
    }
  }catch{byId('sync').textContent='Live update unavailable. Check GitHub for the latest activity.'}
  try{
    const issues=await read('issues?state=all&sort=created&direction=desc&per_page=100')
    for(const issue of issues){
      if(![30,31,32].includes(issue.number))continue
      const votes=issue.reactions?.['+1']
      if(Number.isSafeInteger(votes))byId('v'+issue.number).textContent=votes+' 👍 ↗'
    }
  }catch{ /* Direct voting links remain available. */ }
}
refresh()
setInterval(()=>{if(!document.hidden)refresh()},300000)

// Add only manually checked feedback thread quotes. Remove withdrawn entries.
const verifiedReviews = []
for (const review of verifiedReviews) {
  if (!review.consent || !review.verifiedOn || !review.quote || !review.handle ||
      !Number.isSafeInteger(review.commentId) || review.commentId < 1) continue
  const section=byId('reviews'), quote=document.createElement('blockquote'), credit=document.createElement('a')
  quote.textContent=review.quote
  credit.href=repo+'/issues/29#issuecomment-'+review.commentId
  credit.textContent='@'+review.handle+' · checked '+review.verifiedOn
  section.append(quote,credit)
  section.hidden=false
}
