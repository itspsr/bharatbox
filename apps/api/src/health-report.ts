import {warnings} from './maintenance';
import {statfs,readFile} from 'node:fs/promises';
import type {Pool} from 'pg';
import {healthPolicy} from './health-policy';

export function volumeNumbers(info:{blocks:bigint;bavail:bigint;bsize:bigint},minFree=10){
  const total=info.blocks*info.bsize,free=info.bavail*info.bsize;
  return {totalBytes:total.toString(),freeBytes:free.toString(),low:total>0n&&free*100n<total*BigInt(minFree)};
}
export async function volume(path:string|undefined,minFree=10){
  if(!path)return null;
  try{return volumeNumbers(await statfs(path,{bigint:true}),minFree);}catch{return null;}
}
export function smartSummary(value:unknown){
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const status=row.status;
  if(status!=='passed'&&status!=='warning'&&status!=='failed'&&status!=='unavailable')return null;
  const temp=row.temperatureC;
  return {status,temperatureC:typeof temp==='number'&&Number.isFinite(temp)&&temp>=0&&temp<=150?temp:null};
}
export function backupSummary(value:unknown,now=Date.now()){
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const date=(key:string,future=false)=>{
    const time=typeof row[key]==='string'?Date.parse(row[key]):NaN;
    return Number.isFinite(time)&&(future||time<=now)?new Date(time).toISOString():null;
  };
  const state=row.state==='success'||row.state==='failed'||row.state==='running'?row.state:null;
  const lastSuccess=date('lastSuccess');
  if(!lastSuccess&&!state)return null;
  const retention=typeof row.retentionPolicy==='string'&&/^\d{1,3},\d{1,3},\d{1,3}$/.test(row.retentionPolicy)?row.retentionPolicy.split(',').map(Number):[];
  const retentionStatus=retention.length===3&&retention.every(n=>n>=1&&n<=365)?{retentionPolicy:retention,lastRetention:date('lastRetention')}:{};
  return {lastSuccess,lastAttempt:date('lastAttempt'),lastCheck:date('lastCheck'),nextRun:date('nextRun',true),state,...retentionStatus};
}
async function report(path:string|undefined,kind:'smart'|'backup'){
  if(!path)return null;
  try{
    const value=JSON.parse(await readFile(path,'utf8')) as Record<string,unknown>;
    if(kind==='smart')return smartSummary(value);
    return backupSummary(value);
  }catch{return null;}
}
export function integritySummary(value:unknown,now=Date.now()){
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const date=typeof row.checkedAt==='string'?Date.parse(row.checkedAt):NaN;
  if(!Number.isFinite(date)||date>now||!['passed','failed','unavailable'].includes(String(row.status)))return null;
  const status=row.status as 'passed'|'failed'|'unavailable';
  return {status,checkedAt:new Date(date).toISOString(),stale:now-date>8*86400000};
}
async function integrityReport(path:string|undefined){
  if(!path)return null;
  try{return integritySummary(JSON.parse(await readFile(path,'utf8')));}catch{return null;}
}
export function updateSummary(value:unknown,now=Date.now()){
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const date=typeof row.checkedAt==='string'?Date.parse(row.checkedAt):NaN;
  if(!Number.isFinite(date)||date>now||!['available','current','unavailable'].includes(String(row.state)))return null;
  const semver=(v:unknown)=>typeof v==='string'&&v.length<=100&&/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(v)?v:null;
  const installed=semver(row.installed),latest=semver(row.latest);
  const stale=now-date>48*3600000;
  return {state:row.state as 'available'|'current'|'unavailable',installed,latest,stale,checkedAt:new Date(date).toISOString(),
    available:!stale&&row.state==='available'&&!!installed&&!!latest};
}
async function updateReport(path:string|undefined){
  if(!path)return null;
  try{return updateSummary(JSON.parse(await readFile(path,'utf8')));}catch{return null;}
}
export async function healthReport(db:Pool){
  const policy=await healthPolicy(db);
  const [database,jobs,videos,pending,os,data,smart,backup,integrity,update]=await Promise.all([
    db.query<{bytes:string}>('SELECT pg_database_size(current_database())::text AS bytes'),
    db.query<{status:string;count:string}>('SELECT status,count(*) FROM media_jobs GROUP BY status'),
    db.query(`SELECT count(*) FILTER(WHERE status='ready')::int AS ready,
      count(*) FILTER(WHERE status='queued')::int AS queued,
      count(*) FILTER(WHERE status='failed')::int AS failed,
      count(*) FILTER(WHERE failure_code='missing_tool')::int AS missing,
      array_agg(progress ORDER BY available_at) FILTER(WHERE status='running') AS active
      FROM media_jobs WHERE is_video`),
    db.query<{count:string}>('SELECT count(*) FROM upload_sessions WHERE completed_item IS NULL'),
    volume('/',policy.freePercent),volume(process.env.BB_HEALTH_DATA_PATH,policy.freePercent),
    report(process.env.BB_SMART_REPORT,'smart'),report(process.env.BB_BACKUP_REPORT,'backup'),integrityReport(process.env.BB_INTEGRITY_REPORT),updateReport(process.env.BB_UPDATE_REPORT),
  ]);
  const stale=await db.query("SELECT EXISTS(SELECT FROM media_jobs WHERE (status='running' AND lease_until<now()) OR (status='queued' AND available_at<now()-($1::int*interval '1 minute'))) AS stuck",[policy.queueMinutes]);
  const alerts=warnings({containerVolume:os,dataVolume:data,smart:smart&&'status' in smart?smart:null,backup:backup&&'lastSuccess' in backup?backup:null},stale.rows[0].stuck,Date.now(),
    policy.backupDays,process.env.BB_UPDATE_AVAILABLE==='1'||update?.available===true,process.env.BB_DB_INTEGRITY_FAILED!=='1'&&integrity?.status!=='failed',policy.smartTemperature);
  return {alerts,policy,update,database:{reachable:true,bytes:database.rows[0].bytes,integrity},containerVolume:os,dataVolume:data,smart,backup,
    videos:videos.rows[0],media:Object.fromEntries(jobs.rows.map(row=>[row.status,Number(row.count)])),pendingUploads:Number(pending.rows[0].count),
    uptimeSeconds:Math.floor(process.uptime()),version:process.env.npm_package_version??'3.1.0-beta.1'};
}
export function deviceLabel(agent:unknown){
  if(typeof agent!=='string')return 'Unknown device';
  const platform=/Android/i.test(agent)?'Android':/iPhone|iPad/i.test(agent)?'iOS':/Windows/i.test(agent)?'Windows':/Macintosh/i.test(agent)?'macOS':/Linux/i.test(agent)?'Linux':'Unknown device';
  const browser=/Edg\//i.test(agent)?'Edge':/Firefox\//i.test(agent)?'Firefox':/Chrome\//i.test(agent)?'Chrome':/Safari\//i.test(agent)?'Safari':'Browser';
  return platform+' · '+browser;
}
