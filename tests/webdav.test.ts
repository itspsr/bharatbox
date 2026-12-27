import assert from 'node:assert/strict';
import {test} from 'node:test';
import {segments,byteRange,precondition,destination,davTimestamp} from '../apps/api/src/webdav';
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

test('DAV destinations reject other origins and escaped collection boundaries',()=>{
 const origin='https://home.test';
 assert.deepEqual(destination(origin+'/api/webdav/Camera/%C3%A9.png',origin),['Camera','é.png']);
 assert.deepEqual(destination('/api/webdav/abc',origin),['abc']);
 for(const value of ['https://home.test.example/api/webdav/x','/api/webdav/%2E%2E/x','/api/webdav/','/api/webdav/a?b','/api/webdav/x%2Fy','/api/webdavx/x','//evil/api/webdav/foo']){
   assert.throws(()=>destination(value,origin));
 }
});
test('DAV overwrite conditions use strong If-Match and weak If-None-Match',()=>{
 const tag='"v1"';
 precondition('"v2", "v1"',undefined,tag);
 precondition(undefined,'*',undefined);
 assert.throws(()=>precondition('*',undefined,undefined));
 assert.throws(()=>precondition('W/"v1"',undefined,tag));
 assert.throws(()=>precondition(undefined,'W/"v1"',tag));
 assert.throws(()=>precondition(undefined,'*',tag));
});
test('DAV timestamp patch accepts simple DAV timestamps only',()=>{
 const stamp='Tue, 15 Dec 2026 09:00:00 GMT';
 const body='<D:propertyupdate xmlns:D="DAV:"><D:set><D:prop><D:getlastmodified>'+stamp+'</D:getlastmodified></D:prop></D:set></D:propertyupdate>';
 assert.equal(davTimestamp(body).toUTCString(),stamp);
 assert.equal(davTimestamp(body.replaceAll('D:','').replace('xmlns:D','xmlns')).toUTCString(),stamp);
 for(const invalid of [body.replace(stamp,'invalid'),body.replace('DAV:','other:'),body+body,'<!DOCTYPE x>'+body,body.replace(stamp,'<D:foo/>')])assert.throws(()=>davTimestamp(invalid));
});
