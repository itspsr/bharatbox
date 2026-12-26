import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deviceLabel,smartSummary,volumeNumbers} from '../apps/api/src/health-report';
test('health metrics avoid raw device strings and use actual available blocks',()=>{
  assert.deepEqual(volumeNumbers({blocks:100n,bavail:9n,bsize:4096n}),{totalBytes:'409600',freeBytes:'36864',low:true});
  assert.equal(deviceLabel('Mozilla Android Chrome/123 private device serial'),'Android · Chrome');
  assert.deepEqual(smartSummary({status:'passed',temperatureC:41,serial:'private'}),{status:'passed',temperatureC:41});
  assert.equal(smartSummary({status:'arbitrary'}),null);
  assert.deepEqual(smartSummary({status:'failed',temperatureC:999}),{status:'failed',temperatureC:null});
});
