import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deviceLabel,smartSummary,volumeNumbers,backupSummary} from '../apps/api/src/health-report';
test('health metrics avoid raw device strings and use actual available blocks',()=>{
  assert.deepEqual(volumeNumbers({blocks:100n,bavail:9n,bsize:4096n}),{totalBytes:'409600',freeBytes:'36864',low:true});
  assert.equal(deviceLabel('Mozilla Android Chrome/123 private device serial'),'Android · Chrome');
  assert.deepEqual(smartSummary({status:'passed',temperatureC:41,serial:'private'}),{status:'passed',temperatureC:41});
  assert.equal(smartSummary({status:'arbitrary'}),null);
  assert.deepEqual(smartSummary({status:'failed',temperatureC:999}),{status:'failed',temperatureC:null});
});

test('backup status exposes only dates and bounded schedule state, including first failure',()=>{
  const now=Date.parse('2026-12-27T00:00:00Z');
  assert.deepEqual(backupSummary({state:'failed',lastAttempt:'2026-12-26T22:00:00Z',nextRun:'2026-12-27T01:00:00Z',repo:'private'},now),
    {state:'failed',lastSuccess:null,lastAttempt:'2026-12-26T22:00:00.000Z',nextRun:'2026-12-27T01:00:00.000Z',lastCheck:null});
  assert.equal(backupSummary({lastSuccess:'2027-01-01'},now),null);
});

test('configurable thresholds are strict and integrity summaries are honest',async()=>{
  const {parseHealthPolicy}=await import('../apps/api/src/health-policy');
  const {integritySummary}=await import('../apps/api/src/health-report');
  const policy={freePercent:20,backupDays:3,queueMinutes:20,smartTemperature:50};
  assert.deepEqual(parseHealthPolicy(policy),policy);
  for(const bad of [{...policy,freePercent:0},{...policy,queueMinutes:1441},{...policy,backupDays:'3'},{...policy,extra:true}])assert.throws(()=>parseHealthPolicy(bad));
  assert.equal(volumeNumbers({blocks:100n,bavail:15n,bsize:4096n},20).low,true);
  assert.equal(volumeNumbers({blocks:100n,bavail:15n,bsize:4096n},10).low,false);
  const now=Date.parse('2026-12-27T00:00Z');
  assert.deepEqual(integritySummary({status:'failed',checkedAt:'2026-12-25T00:00Z',error:'private'},now),{status:'failed',checkedAt:'2026-12-25T00:00:00.000Z',stale:false});
  assert.equal(integritySummary({status:'passed',checkedAt:'2026-12-01T00:00Z'},now)?.stale,true);
  assert.equal(integritySummary({status:'passed',checkedAt:'2027-01-01T00:00Z'},now),null);
});

test('release report rejects future and stale observations and does not expose private data', async()=>{
  const {updateSummary}=await import('../apps/api/src/health-report');
  const now=Date.parse('2026-12-28T00:00Z');
  const row={state:'available',checkedAt:'2026-12-27T00:00Z',installed:'3.0.0',latest:'3.1.0',internal:'fixture'};
  assert.deepEqual(updateSummary(row,now),{state:'available',checkedAt:'2026-12-27T00:00:00.000Z',installed:'3.0.0',latest:'3.1.0',stale:false,available:true});
  assert.equal(updateSummary({...row,checkedAt:'2026-12-20'},now)?.available,false);
  assert.equal(updateSummary({...row,checkedAt:'2027-01-01'},now),null);
  assert.equal(updateSummary({...row,latest:'private'},now)?.available,false);
});
