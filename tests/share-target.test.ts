import assert from 'node:assert/strict';
import {test} from 'node:test';
import {allowedShareRequest,readSharedFiles,saveSharedFile,MAX_SHARE_BYTES} from '../apps/web/app/share-target/upload-shared';

function form(type='image/png',site='same-origin',origin='https://box.example') {
  const data=new FormData();data.append('files',new File(['data'],'photo.png',{type}));
  return new Request('https://box.example/share-target',{method:'POST',body:data,headers:{origin,'sec-fetch-site':site}});
}
test('share target rejects cross-site requests and accepts bounded supported content',async()=>{
  assert.equal(allowedShareRequest(form(),'https://box.example'),true);
  assert.equal(allowedShareRequest(form('image/png','cross-site','https://attacker.example'),'https://box.example'),false);
  assert.equal(allowedShareRequest(form('image/png','same-origin','https://attacker.example'),'https://box.example'),false);
  assert.equal((await readSharedFiles(form()))[0].name,'photo.png');
  await assert.rejects(readSharedFiles(form('application/javascript')),/invalid/);
});
test('declared oversized and streamed body limits are enforced',async()=>{
  const req=form();req.headers.set('content-length',String(MAX_SHARE_BYTES+1));
  await assert.rejects(readSharedFiles(req),/size/);
  const large = new FormData();
  large.append('files',new File([new Uint8Array(MAX_SHARE_BYTES)],'big.png',{type:'image/png'}));
  await assert.rejects(readSharedFiles(new Request('https://box.example/share-target',{method:'POST',body:large})),/size/);
});
test('share delegates to the authenticated resumable API and cancels failed sessions',async()=>{
  const id='12345678-1234-1234-1234-123456789abc';
  const calls:string[]=[];
  let fail=false;
  const api:typeof fetch=async (path,init)=>{
    calls.push(String(path)+':'+init?.method);
    if(init?.method==='POST'&&path==='drive/uploads')return Response.json({id,partBytes:2});
    return new Response(null,{status:fail&&init?.method==='PUT'?500:204});
  };
  const file=new File(['abcdef'],'photo.png',{type:'image/png'});
  assert.equal(await saveSharedFile(file,api),true);
  assert.deepEqual(calls,[ 'drive/uploads:POST',...Array.from({length:3},(_,i)=>'drive/uploads/'+id+'/parts/'+(i+1)+':PUT'),'drive/uploads/'+id+'/complete:POST']);
  fail=true;calls.length=0;
  assert.equal(await saveSharedFile(file,api),false);
  assert.equal(calls.at(-1),'drive/uploads/'+id+':DELETE');
});
