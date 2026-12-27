import type { Pool } from 'pg';
import { BadRequestException } from '@nestjs/common';

export function limits(body:unknown){
  const {days,count}=(body??{}) as {days:number;count:number};
  if(!Number.isInteger(days)||days<1||days>3650||!Number.isInteger(count)||count<100||count>10000000)
    throw new BadRequestException('Choose 1–3650 days and 100–10000000 records');
  return {days,count};
}
export async function retain(db:Pool){
  // The archive insert and deletion are one atomic statement. Failure rolls back both.
  return db.query(`WITH policy AS (SELECT * FROM activity_policy WHERE singleton),
    candidates AS (
      SELECT sequence FROM account_activity WHERE
        recorded_at < now()-(SELECT days FROM policy)*interval '1 day'
        OR sequence <= (SELECT sequence FROM account_activity ORDER BY sequence DESC
          OFFSET (SELECT keep_count FROM policy) LIMIT 1)
      ORDER BY sequence LIMIT 2000 FOR UPDATE SKIP LOCKED
    ), moved AS (
      DELETE FROM account_activity WHERE EXISTS(SELECT 1 FROM policy)
        AND sequence IN (SELECT sequence FROM candidates) RETURNING *
    )
    INSERT INTO activity_archive(sequence,owner_id,entry)
    SELECT sequence,owner_id,to_jsonb(moved)||jsonb_build_object('sequence',sequence::text) FROM moved`);
}

type Health={
  containerVolume:{low:boolean}|null;dataVolume:{low:boolean}|null;
  smart:{status?:string;temperatureC?:number|null}|null;
  backup:{lastSuccess?:string}|null;
};
export function warnings(report:Health,stuck:boolean,now=Date.now(),days=7,update=false,integrity=true){
  const alerts:string[]=[];
  if(report.containerVolume?.low||report.dataVolume?.low)alerts.push('space');
  if(report.smart?.status==='failed'||report.smart?.status==='warning'||(report.smart?.temperatureC??0)>=55)alerts.push('disk');
  if(report.backup?.lastSuccess && now-Date.parse(report.backup.lastSuccess)>days*86400000)alerts.push('backup');
  if(stuck)alerts.push('queue');
  if(update)alerts.push('available');
  if(!integrity)alerts.push('database');
  return alerts;
}
