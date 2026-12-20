/* eslint-disable @typescript-eslint/no-require-imports */
const assert=require('node:assert/strict')
module.exports=async function contract(origin,auth){
 const base=origin+'/api/drive/'
 const name='familytrip'+Date.now()+'.txt'
 const bytes=Buffer.from('BharatBox family sample')
 async function call(path,method='GET',body){
  const headers={Origin:origin,...auth}
  if(body)headers['Content-Type']=Buffer.isBuffer(body)?'application/octet-stream':'application/json'
  const response=await fetch(base+path,{method,headers,body})
  assert.ok(response.ok,method+' returned '+response.status)
  return response
 }
 const denied=await fetch(base+'items')
 assert.ok([401,403].includes(denied.status))
 const start=await (await call('uploads','POST',JSON.stringify({name,bytes:bytes.length}))).json()
 const path='uploads/'+start.id
 assert.equal((await call(path+'/parts/1','PUT',bytes)).status,204)
 const file=await (await call(path+'/complete','POST')).json()
 assert.deepEqual(Buffer.from(await (await call('files/'+file.id)).arrayBuffer()),bytes)
 const hits=await (await call('search?q='+name.split('.')[0])).json()
 assert.ok(hits.items.some(x=>x.name===name))
 const item='items/'+file.id
 assert.equal((await call(item+'/trash','POST')).status,204)
 assert.equal((await fetch(base+'files/'+file.id,{headers:auth})).status,404)
 assert.ok((await (await call('trash')).json()).some(x=>x.id===file.id))
 assert.ok(!(await (await call('search?q='+name.split('.')[0])).json()).items.some(x=>x.id===file.id))
 await call(item+'/restore','POST','{}')
 assert.deepEqual(Buffer.from(await (await call('files/'+file.id)).arrayBuffer()),bytes)
}
