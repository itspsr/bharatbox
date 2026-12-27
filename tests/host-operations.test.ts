import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHostRequest,cleanSnapshotList} from '../apps/api/src/host-operations';

test('host operations accept only fixed operations and verified snapshot IDs',()=>{
  assert.deepEqual(parseHostRequest({action:'backup'}),{action:'backup',snapshot:null,objects:null});
  assert.deepEqual(parseHostRequest({action:'recover',snapshot:'a'.repeat(64),confirm:true}),{action:'recover',snapshot:'a'.repeat(64),objects:null});
  for(const input of [{action:'shell'},{action:'update',command:'anything'},{action:'update'},{action:'recover',snapshot:'a'.repeat(64),confirm:true,objects:['../bad']},{action:'recover',snapshot:'../file'},{action:'backup',snapshot:'a'.repeat(64)}])assert.throws(()=>parseHostRequest(input));
});
test('host snapshot receipts never expose repository paths or arbitrary provider output',()=>{
  assert.deepEqual(cleanSnapshotList([{id:'b'.repeat(64),time:'2026-01-01T00:00:00Z',path:'private'}]),[{id:'b'.repeat(64),time:'2026-01-01T00:00:00.000Z'}]);
  assert.throws(()=>cleanSnapshotList([{id:'bad',time:'bad'}]));
});
