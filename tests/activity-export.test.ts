import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activityCsv} from '../apps/web/app/activity-export';

test('activity CSV includes fixed fields, exact bigint sequence and RFC-style escaping', () => {
  const csv = activityCsv([{sequence:'9223372036854775807', owner_id:'fixture', category:'a,b',operation:'a"b',recorded_at:'2026-12-01T00:00:00Z'}]);
  assert.equal(csv, '"sequence","accountId","category","operation","recordedAt"\r\n"9223372036854775807","fixture","a,b","a""b","2026-12-01T00:00:00Z"\r\n');
});
test('activity CSV neutralizes spreadsheet formulas, excludes unexpected metadata', () => {
  const row = {accountId:'=1+1',category:'  @X',operation:'\t+1',recordedAt:'normal',extra:'private supplemental value'};
  const csv=activityCsv([row]);
  assert.ok(csv.includes('"\'=1+1","\'  @X","\'\t+1","normal"'));
  assert.doesNotMatch(csv,/private supplemental/);
  assert.equal(activityCsv([]).split('\r\n').length,2);
});
