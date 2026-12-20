function addresses(interfaces){
 return [...new Set(Object.values(interfaces).flat().filter(x=>x&&!x.internal&&x.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>x.address))]
}
function admission(){
 const failures=new Map()
 let peer
 return (ip,valid,now)=>{
  const entry=failures.get(ip)
  if(entry&&now<entry.until&&entry.count>=6)return 429
  if(!valid||peer&&ip!==peer){
   if(!entry||now>=entry.until){
    if(failures.size>=256)failures.delete(failures.keys().next().value)
    failures.set(ip,{count:1,until:now+60000})
   }else entry.count++
   return 403
  }
  failures.delete(ip)
  peer=ip
  return 200
 }
}
module.exports={addresses,admission}
