import type { Pool,PoolClient } from 'pg';
import { BadRequestException } from '@nestjs/common';

export function limits(body:unknown){
  const {days,count}=(body??{}) as {days:number;count:number};
  if(!Number.isInteger(days)||days<1||days>3650||!Number.isInteger(count)||count<100||count>10000000)
    throw new BadRequestException('Choose 1–3650 days and 100–10000000 records');
  return {days,count};
}
export function archiveLimits(body:unknown){
  const value=(body??{}) as {prune?:unknown};
  if(value.prune===undefined||value.prune===null)return null;
  return limits(value.prune);
}
export function exportedSequences(body:unknown){
  const ids=(body as {sequences?:unknown})?.sequences;
  if(!Array.isArray(ids)||!ids.length||ids.length>1000||
    ids.some(id=>typeof id!=='string'||!/^\d{1,19}$/.test(id)||BigInt(id)<1n||BigInt(id)>9223372036854775807n))
    throw new BadRequestException('Invalid archive export confirmation');
  return [...new Set(ids as string[])];
}
export async function confirmExport(db:Pool|PoolClient,ids:string[]){
  return db.query('UPDATE activity_archive SET exported_at=coalesce(exported_at,now()) WHERE sequence=ANY($1::bigint[])',[ids]);
}
export async function pruneArchive(db:Pool|PoolClient){
  return db.query(`WITH policy AS (SELECT * FROM activity_policy WHERE singleton AND prune_days IS NOT NULL AND prune_count IS NOT NULL),
     candidates AS (
       SELECT sequence FROM activity_archive WHERE exported_at IS NOT NULL AND EXISTS(SELECT 1 FROM policy)
       AND (archived_at<now()-(SELECT prune_days FROM policy)*interval '1 day'
         OR sequence<=(SELECT sequence FROM activity_archive ORDER BY sequence DESC OFFSET coalesce((SELECT prune_count FROM policy),0) LIMIT 1))
       ORDER BY sequence LIMIT 2000 FOR UPDATE SKIP LOCKED
     ) DELETE FROM activity_archive WHERE sequence IN(SELECT sequence FROM candidates)`);
}
export async function retain(db:Pool|PoolClient){
  // The archive insert and deletion are one atomic statement. Failure rolls back both.
  await db.query(`WITH policy AS (SELECT * FROM activity_policy WHERE singleton),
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
  return pruneArchive(db);
}

type Health={
  containerVolume:{low:boolean}|null;dataVolume:{low:boolean}|null;
  smart:{status?:string;temperatureC?:number|null}|null;
  backup:{lastSuccess?:string|null;state?:string|null;lastAttempt?:string|null}|null;
};
export function warnings(report:Health,stuck:boolean,now=Date.now(),days=7,update=false,integrity=true,smartTemperature=55){
  const alerts:string[]=[];
  if(report.containerVolume?.low||report.dataVolume?.low)alerts.push('space');
  if(report.smart?.status==='failed'||report.smart?.status==='warning'||(report.smart?.temperatureC??0)>=smartTemperature)alerts.push('disk');
  if(report.backup?.state==='failed'||(report.backup?.lastSuccess && now-Date.parse(report.backup.lastSuccess)>days*86400000)||
    (report.backup?.state==='running'&&report.backup.lastAttempt&&now-Date.parse(report.backup.lastAttempt)>days*86400000))alerts.push('backup');
  if(stuck)alerts.push('queue');
  if(update)alerts.push('available');
  if(!integrity)alerts.push('database');
  return alerts;
}
