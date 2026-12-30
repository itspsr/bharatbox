import {BadRequestException,ConflictException} from '@nestjs/common';
import type {Pool,PoolClient} from 'pg';
type Database=Pool|PoolClient;
const actions=['backup','check','snapshots','recover','update','test-alerts'] as const;
type Action=typeof actions[number];
export type HostRequest={action:Action;snapshot:string|null;objects:string[]|null};
export const snapshotId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
export function parseHostRequest(body:unknown):HostRequest{
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const row=body as Record<string,unknown>;
  if(Object.keys(row).some(k=>!['action','snapshot','objects','confirm'].includes(k))||!actions.includes(row.action as Action))throw new BadRequestException('Unknown operation');
  const action=row.action as Action;
  if(action==='recover'?!snapshotId(row.snapshot):row.snapshot!==undefined&&row.snapshot!==null)throw new BadRequestException('Choose a verified snapshot');
  if((action==='recover'||action==='update')&&row.confirm!==true)throw new BadRequestException('Confirm this operation');
  if(row.objects!==undefined&&row.objects!==null&&(action!=='recover'||!Array.isArray(row.objects)||!row.objects.length||row.objects.length>100||row.objects.some(id=>typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))))throw new BadRequestException('Choose up to 100 file version IDs');
  return {action,snapshot:action==='recover'?row.snapshot as string:null,objects:Array.isArray(row.objects)?[...new Set(row.objects as string[])]:null};
}
export function cleanSnapshotList(value:unknown){
  if(!Array.isArray(value))throw new BadRequestException();
  return value.slice(0,30).map(row=>{
    if(!row||!snapshotId(row.id)||typeof row.time!=='string'||!Number.isFinite(Date.parse(row.time)))throw new BadRequestException();
    return {id:row.id as string,time:new Date(row.time).toISOString()};
  });
}
export async function hostState(db:Database){
  const state=(await db.query(`SELECT heartbeat_at AS "lastSeen",heartbeat_at>now()-interval '15 minutes' AS connected,
    backup_capable AS backup,recover_capable AS recover,update_capable AS "update",alert_capable AS alerts,scheduled_backup AS scheduled,
    destination,destinations,keep_all AS "keepAll",nightly_hour AS hour
    FROM host_operation_state WHERE singleton`)).rows[0];
  const operations=(await db.query(`SELECT id,action,destination,snapshot,status,requested_at AS "requestedAt",finished_at AS "finishedAt",result
    FROM host_operations ORDER BY requested_at DESC,id LIMIT 20`)).rows;
  return { ...state,connected:state?.connected===true,operations };
}
const targets=['default','usb','s3','rclone'];
export function parseSchedule(body:unknown){
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BadRequestException();
  const row=body as Record<string,unknown>;
  if(typeof row.enabled!=='boolean')throw new BadRequestException();
  if(Object.keys(row).length===1)return {enabled:row.enabled};
  const {destination,keepAll,hour}=row;
  if(Object.keys(row).length!==4||typeof destination!=='string'||!targets.includes(destination)||
     typeof keepAll!=='boolean'||(hour!==null&&(typeof hour!=='number'||!Number.isInteger(hour)||hour<0||hour>23))){
    throw new BadRequestException('Invalid backup preferences');
  }
  return {enabled:row.enabled,destination,keepAll,hour};
}
export async function setSchedule(db:Database,body:unknown){
  const row=parseSchedule(body);
  const updated=await db.query(`UPDATE host_operation_state SET scheduled_backup=$1,
    destination=COALESCE($2::text,destination),keep_all=COALESCE($3::boolean,keep_all),
    nightly_hour=CASE WHEN $2::text IS NULL THEN nightly_hour ELSE $4::smallint END
    WHERE singleton AND ($2::text IS NULL OR ($2=ANY(destinations)
      AND NOT EXISTS (SELECT 1 FROM host_operations WHERE status IN ('queued','running'))))
    AND (NOT $1 OR (backup_capable AND heartbeat_at>now()-interval '15 minutes'))
    RETURNING scheduled_backup AS scheduled`,[row.enabled,row.destination??null,row.keepAll??null,row.hour??null]);
  if(!updated.rowCount)throw new ConflictException('Check host availability, destination and active jobs');
  return updated.rows[0];
}
export async function enqueueHost(db:Database,input:HostRequest){
  try{
    const result=await db.query(`INSERT INTO host_operations(action,snapshot,object_ids,destination)
      SELECT $1,$2,$3::jsonb,destination FROM host_operation_state WHERE singleton AND heartbeat_at>now()-interval '15 minutes'
      AND CASE WHEN $1='update' THEN update_capable WHEN $1='recover' THEN recover_capable WHEN $1='test-alerts' THEN alert_capable ELSE backup_capable END FOR UPDATE
      RETURNING id,status`,[input.action,input.snapshot,input.objects?JSON.stringify(input.objects):null]);
    if(!result.rowCount)throw new ConflictException('The requested host capability is not connected');
    return result.rows[0];
  }catch(error){if((error as {code?:string}).code==='23505')throw new ConflictException('A host operation is already in progress');throw error;}
}
export async function claimHost(db:Pool,flags:{backup:boolean;recover:boolean;update:boolean;alerts:boolean},destinations:string[]=['default']){
  if(!Array.isArray(destinations)||!destinations.length||destinations.length>4||destinations.some(v=>!targets.includes(v)))throw new BadRequestException();
  const tx=await db.connect();
  try{
    await tx.query('BEGIN');
    const state=(await tx.query(`UPDATE host_operation_state SET heartbeat_at=now(),backup_capable=$1,recover_capable=$2,update_capable=$3,alert_capable=$4,destinations=$5::text[]
      WHERE singleton RETURNING scheduled_backup AS scheduled,destination,keep_all AS "keepAll",nightly_hour AS hour`,[flags.backup,flags.recover,flags.update,flags.alerts,destinations])).rows[0];
    // Stale requests cannot unexpectedly execute days later. A crashed long
    // operation is never silently repeated, particularly an update or restore.
    await tx.query(`UPDATE host_operations SET status='failed',finished_at=now() WHERE
      (status='queued' AND requested_at<now()-interval '15 minutes') OR (status='running' AND started_at<now()-interval '24 hours')`);
    const job=(await tx.query(`UPDATE host_operations SET status='running',started_at=now() WHERE id=(
      SELECT id FROM host_operations WHERE status='queued' AND
      CASE WHEN action='update' THEN $3::boolean WHEN action='recover' THEN $2::boolean WHEN action='test-alerts' THEN $4::boolean ELSE $1::boolean END
      ORDER BY requested_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,action,destination,snapshot,object_ids AS objects`,[flags.backup,flags.recover,flags.update,flags.alerts])).rows[0]??null;
    const active=(await tx.query("SELECT EXISTS(SELECT 1 FROM host_operations WHERE status IN ('queued','running')) AS active")).rows[0].active;
    await tx.query('COMMIT');return {...state,scheduled:state?.scheduled===true,job,active};
  }catch(error){await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
export async function finishHost(db:Database,id:string,status:string,result:unknown){
  if(!/^[0-9a-f-]{36}$/.test(id)||!['success','failed','rolled_back'].includes(status))throw new BadRequestException();
  const clean=result===null?null:cleanSnapshotList(result);
  const updated=await db.query(`UPDATE host_operations SET status=$2,result=$3,finished_at=now()
    WHERE id=$1 AND status='running' AND ($3::jsonb IS NULL OR action='snapshots')`,[id,status,clean===null?null:JSON.stringify(clean)]);
  if(!updated.rowCount)throw new ConflictException('Operation no longer active');
}
