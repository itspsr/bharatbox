import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DavLengthError,streamDavParts} from '../apps/api/src/dav-parts';

async function* source(...chunks:string[]){for(const chunk of chunks)yield Buffer.from(chunk);}

test('WebDAV single short, empty and multipart final remainder have exact bytes',async()=>{
  for(const [segments,size,expected] of [[['a'],1,['a']],[[],0,[]],[['abc','defgh','i'],9,['abcd','efgh','i']],[['abcd','efgh'],8,['abcd','efgh']]] as const){
    const written:string[]=[];
    await streamDavParts(source(...segments),size,4,async(number,content)=>{
      assert.equal(number,written.length+1);written.push(content.toString());
    });
    assert.deepEqual(written,expected);
  }
});
test('WebDAV rejects truncated and oversized streams and stops when part storage fails',async()=>{
  await assert.rejects(streamDavParts(source('abc'),4,4,async()=>{}),DavLengthError);
  await assert.rejects(streamDavParts(source('abcde'),4,4,async()=>{}),DavLengthError);
  let count=0;await assert.rejects(streamDavParts(source('abcdefgh'),8,4,async()=>{count++;throw new Error('offline');}),/offline/);
  assert.equal(count,1);
});

test('bounded temporary WebDAV upload stages exact bytes and releases its slot on error',async()=>{
  const {withDavSpool,DavSpoolError}=await import('../apps/api/src/dav-parts');
  await assert.rejects(withDavSpool(source('12345'),4,async()=>{}),e=>e instanceof DavSpoolError&&e.status===413);
  await assert.rejects(withDavSpool(source('abcd'),10,async()=>{throw new Error('storage offline')}),/storage offline/);
  const result=await withDavSpool(source('abc','defgh'),10,async(stream,size)=>{
    assert.equal(size,8);
    await assert.rejects(withDavSpool(source('a'),10,async()=>{}),e=>e instanceof DavSpoolError&&e.status===503);
    const parts:string[]=[];
    await streamDavParts(stream,size,3,async(_,part)=>{parts.push(part.toString());});
    return parts;
  });
  assert.deepEqual(result,['abc','def','gh']);
  assert.equal(await withDavSpool(source(),0,async(_,size)=>size),0);
});
