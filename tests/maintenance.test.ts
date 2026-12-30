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
  assert.deepEqual(warnings({...healthy,backup:{state:'failed'}},false),['backup']);
  const report={...healthy,dataVolume:{low:true},smart:{status:'warning'},backup:{lastSuccess:'2026-01-01T00:00:00Z'}};
  assert.deepEqual(warnings(report,true,Date.parse('2026-01-09'),7,true,false),['space','disk','backup','queue','available','database']);
  assert.deepEqual(warnings({...healthy,smart:{temperatureC:55}},false),['disk']);
});

test('pruning is optional and requires bounded exact export identities',async()=>{
  const {archiveLimits,exportedSequences}=await import('../apps/api/src/maintenance');
  assert.equal(archiveLimits({}),null);
  assert.deepEqual(archiveLimits({prune:{days:365,count:100}}),{days:365,count:100});
  assert.throws(()=>archiveLimits({prune:{days:0,count:100}}));
  assert.deepEqual(exportedSequences({sequences:['9007199254740993','9007199254740993','2']}),['9007199254740993','2']);
  for(const sequences of [[],[1],['0'],['9223372036854775808'],['1; DROP TABLE'],Array(1001).fill('1')])
    assert.throws(()=>exportedSequences({sequences}));
});
