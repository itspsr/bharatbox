import assert from 'node:assert/strict';
import {test} from 'node:test';
import {limits,warnings} from '../apps/api/src/maintenance';

test('retention rejects missing, fractional and oversized policy values',()=>{
  for(const bad of [null,{days:'1',count:100},{days:2,count:99},{days:3651,count:100},{days:3.5,count:121},{days:2,count:10000001}])
    assert.throws(()=>limits(bad));
  assert.deepEqual(limits({days:30,count:100}),{days:30,count:100});
});
test('server alert thresholds distinguish unavailable signals from failing checks',()=>{
  const healthy={containerVolume:null,dataVolume:null,smart:null,backup:null};
  assert.deepEqual(warnings(healthy,false),[]);
  const report={...healthy,dataVolume:{low:true},smart:{status:'warning'},backup:{lastSuccess:'2026-01-01T00:00:00Z'}};
  assert.deepEqual(warnings(report,true,Date.parse('2026-01-09'),7,true,false),['space','disk','backup','queue','available','database']);
  assert.deepEqual(warnings({...healthy,smart:{temperatureC:55}},false),['disk']);
});
