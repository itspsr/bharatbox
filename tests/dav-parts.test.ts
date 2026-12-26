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
