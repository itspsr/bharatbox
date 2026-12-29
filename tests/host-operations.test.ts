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

test('schedule accepts legacy toggle or typed local aliases and whole UTC hours only',async()=>{
  const {parseSchedule}=await import('../apps/api/src/host-operations');
  assert.deepEqual(parseSchedule({enabled:false}),{enabled:false});
  const good={enabled:true,destination:'usb',hour:0,keepAll:true};
  for(const hour of [null,0,23])assert.deepEqual(parseSchedule({...good,hour}),{...good,hour});
  for(const change of [{hour:24},{hour:-1},{hour:1.5},{hour:'2'},{destination:'https://example.test'},
    {destination:'../usb'},{keepAll:1},{enabled:'true'},{path:'elsewhere'}]){
    assert.throws(()=>parseSchedule({...good,...change}));
  }
});
