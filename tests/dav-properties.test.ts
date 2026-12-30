import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFind,parsePatch,reportProperties} from '../apps/api/src/dav-properties';
test('DAV propfind honors namespaces, selective missing properties and propname',()=>{
  const req=parseFind('<d:propfind xmlns:d="DAV:" xmlns:c="urn:custom"><d:prop><d:getetag/><c:color/></d:prop></d:propfind>');
  assert.deepEqual(req,{mode:'selected',properties:[{uri:'DAV:',local:'getetag'},{uri:'urn:custom',local:'color'}]});
  const found=reportProperties(req,[{uri:'DAV:',local:'getetag',value:'<D:getetag>v1</D:getetag>'}]);
  assert.match(found,/200 OK/);assert.match(found,/404 Not Found/);assert.match(found,/urn:custom/);
  assert.equal(parseFind('').mode,'all');
  assert.equal(parseFind('<propfind xmlns="DAV:"><propname/></propfind>').mode,'names');
});
test('DAV patch preserves qualified nested XML and escapes text safely',()=>{
  const [set,remove]=parsePatch('<d:propertyupdate xmlns:d="DAV:" xmlns:c="urn:custom" xmlns:x="urn:child"><d:set><d:prop><c:color x:flag="&quot;"><x:value>&lt;hi&gt;</x:value></c:color></d:prop></d:set><d:remove><d:prop><c:old/></d:prop></d:remove></d:propertyupdate>');
  assert.equal(set.name.uri,'urn:custom');assert.equal(set.operation,'set');assert.match(set.value,/xmlns:x="urn:child"/);assert.match(set.value,/x:flag="&quot;"/);assert.match(set.value,/&lt;hi&gt;/);
  assert.equal(remove.operation,'remove');assert.equal(remove.name.local,'old');
});
test('DAV XML rejects doctype, external entities, malformed and excessively nested inputs',()=>{
  for(const value of ['<!DOCTYPE x SYSTEM "https://example.invalid/secret"><propfind xmlns="DAV:"><allprop/></propfind>','<D:propfind><D:allprop/></D:propfind>','<propfind xmlns="DAV:"><prop/><allprop/></propfind>','<propfind xmlns="DAV:">'+'<a>'.repeat(20)+'</a>'.repeat(20)+'</propfind>'])assert.throws(()=>parseFind(value));
});
