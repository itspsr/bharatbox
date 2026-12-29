import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validAccountEmail,validUploadPart} from '../apps/api/src/input-shapes';
import {bookmarkPage,pdfSource} from '../apps/web/app/pdf-page';

test('account addresses have bounded length and a domain suffix',()=>{
  assert.ok(validAccountEmail('family+1@example.test'));
  for(const value of ['','abc','@host.test','a b@host.test','a@@host.test','a@host','a@host.','a@'+'.'.repeat(100000)]){
    assert.equal(validAccountEmail(value),false);
  }
});

test('upload parts require the expected binary size and a bounded integer index',()=>{
  assert.ok(validUploadPart(10,1,Buffer.alloc(8),8));
  assert.ok(validUploadPart(10,2,Buffer.alloc(2),8));
  for(const data of [null,'ab',[1,2],{length:2,byteLength:2},Buffer.alloc(3),new Uint8Array(2)]){
    assert.equal(validUploadPart(10,2,data,8),false);
  }
  for(const index of [0,-1,1.5,3,NaN,Infinity,10001])assert.equal(validUploadPart(10,index,Buffer.alloc(2),8),false);
});

test('PDF bookmarks are numeric and restricted to a local object URL',()=>{
  const url='blob:https://example.test/fixture';
  assert.equal(pdfSource(url,bookmarkPage('123')),url+'#page=123');
  for(const page of [null,'0','-1','1.5','1&view=Fit','1000000','1\n']){
    assert.equal(bookmarkPage(page),null);
    assert.equal(pdfSource(url,bookmarkPage(page)),url+'#page=1');
  }
  assert.throws(()=>pdfSource('https://example.test',2));
});
