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
