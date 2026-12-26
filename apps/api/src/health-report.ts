import {statfs,readFile} from 'node:fs/promises';
import type {Pool} from 'pg';

export function volumeNumbers(info:{blocks:bigint;bavail:bigint;bsize:bigint}){
  const total=info.blocks*info.bsize,free=info.bavail*info.bsize;
  return {totalBytes:total.toString(),freeBytes:free.toString(),low:total>0n&&free*100n<total*10n};
}
export async function volume(path:string|undefined){
  if(!path)return null;
  try{return volumeNumbers(await statfs(path,{bigint:true}));}catch{return null;}
}
export function smartSummary(value:unknown){
  if(!value||typeof value!=='object')return null;
  const row=value as Record<string,unknown>;
  const status=row.status;
  if(status!=='passed'&&status!=='failed'&&status!=='unavailable')return null;
  const temp=row.temperatureC;
  return {status,temperatureC:typeof temp==='number'&&Number.isFinite(temp)&&temp>=0&&temp<=150?temp:null};
}
async function report(path:string|undefined,kind:'smart'|'backup'){
  if(!path)return null;
  try{
    const value=JSON.parse(await readFile(path,'utf8')) as Record<string,unknown>;
    if(kind==='smart')return smartSummary(value);
    const time=typeof value.lastSuccess==='string'?Date.parse(value.lastSuccess):NaN;
    return Number.isFinite(time)&&time<=Date.now()?{lastSuccess:new Date(time).toISOString()}:null;
  }catch{return null;}
}
export async function healthReport(db:Pool){
  const [database,jobs,pending,os,data,smart,backup]=await Promise.all([
    db.query<{bytes:string}>('SELECT pg_database_size(current_database())::text AS bytes'),
    db.query<{status:string;count:string}>('SELECT status,count(*) FROM media_jobs GROUP BY status'),
    db.query<{count:string}>('SELECT count(*) FROM upload_sessions WHERE completed_item IS NULL'),
    volume('/'),volume(process.env.BB_HEALTH_DATA_PATH),
    report(process.env.BB_SMART_REPORT,'smart'),report(process.env.BB_BACKUP_REPORT,'backup'),
  ]);
  return {database:{reachable:true,bytes:database.rows[0].bytes},containerVolume:os,dataVolume:data,smart,backup,
    media:Object.fromEntries(jobs.rows.map(row=>[row.status,Number(row.count)])),pendingUploads:Number(pending.rows[0].count),
    uptimeSeconds:Math.floor(process.uptime()),version:process.env.npm_package_version??'3.1.0-beta.1'};
}
export function deviceLabel(agent:unknown){
  if(typeof agent!=='string')return 'Unknown device';
  const platform=/Android/i.test(agent)?'Android':/iPhone|iPad/i.test(agent)?'iOS':/Windows/i.test(agent)?'Windows':/Macintosh/i.test(agent)?'macOS':/Linux/i.test(agent)?'Linux':'Unknown device';
  const browser=/Edg\//i.test(agent)?'Edge':/Firefox\//i.test(agent)?'Firefox':/Chrome\//i.test(agent)?'Chrome':/Safari\//i.test(agent)?'Safari':'Browser';
  return platform+' · '+browser;
}
