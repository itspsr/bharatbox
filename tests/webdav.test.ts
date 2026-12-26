import assert from 'node:assert/strict';
import {test} from 'node:test';
import {segments,byteRange} from '../apps/api/src/webdav';
test('WebDAV paths normalize Unicode and reject encoded traversal or separators',()=>{
 assert.deepEqual(segments('/Photos/%E0%A4%AB%E0%A5%8B%E0%A4%9F%E0%A5%8B.jpg'),['Photos','फोटो.jpg']);
 for(const invalid of ['/..','/%2e%2e','/a%2Fb','/a%5Cb','/%00','/%ZZ'])assert.throws(()=>segments(invalid));
});
test('WebDAV supports bounded ranges, suffix ranges and rejects invalid requests',()=>{
 assert.deepEqual(byteRange('bytes=2-5',10),{start:2,end:5});
 assert.deepEqual(byteRange('bytes=-3',10),{start:7,end:9});
 assert.deepEqual(byteRange('bytes=5-',10),{start:5,end:9});
 for(const range of ['bytes=-','bytes=10-','bytes=0-1,4-5','bytes=-0'])assert.throws(()=>byteRange(range,10));
});
