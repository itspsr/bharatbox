import {BadRequestException} from '@nestjs/common';
import type {Pool} from 'pg';

export type HealthPolicy={freePercent:number;backupDays:number;queueMinutes:number;smartTemperature:number};
export function defaultHealthPolicy():HealthPolicy{
  const days=Number(process.env.BB_BACKUP_MAX_DAYS);
  return {freePercent:10,backupDays:Number.isInteger(days)&&days>=1&&days<=90?days:7,queueMinutes:60,smartTemperature:55};
}
export function parseHealthPolicy(value:unknown):HealthPolicy{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new BadRequestException('Choose alert thresholds');
  const row=value as Record<string,unknown>;
  const limits={freePercent:[1,50],backupDays:[1,90],queueMinutes:[5,1440],smartTemperature:[35,80]} as const;
  if(Object.keys(row).length!==4)throw new BadRequestException('Choose all four thresholds');
  for(const [key,[min,max]] of Object.entries(limits)){
    const n=row[key];
    if(typeof n!=='number'||!Number.isInteger(n)||n<min||n>max)throw new BadRequestException('Alert threshold out of range');
  }
  return {freePercent:row.freePercent as number,backupDays:row.backupDays as number,queueMinutes:row.queueMinutes as number,smartTemperature:row.smartTemperature as number};
}
export async function healthPolicy(db:Pool):Promise<HealthPolicy>{
  return (await db.query('SELECT free_percent AS "freePercent",backup_days AS "backupDays",queue_minutes AS "queueMinutes",smart_temperature AS "smartTemperature" FROM health_policy WHERE singleton')).rows[0]??defaultHealthPolicy();
}
export async function saveHealthPolicy(db:Pool,value:unknown){
  const p=parseHealthPolicy(value);
  await db.query(`INSERT INTO health_policy(singleton,free_percent,backup_days,queue_minutes,smart_temperature)
    VALUES(true,$1,$2,$3,$4) ON CONFLICT(singleton) DO UPDATE SET free_percent=$1,backup_days=$2,queue_minutes=$3,smart_temperature=$4`,[p.freePercent,p.backupDays,p.queueMinutes,p.smartTemperature]);
  return p;
}
