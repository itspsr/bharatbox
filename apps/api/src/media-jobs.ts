import type {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import {derivePhoto,maxMediaBytes} from './media-derivatives';
import {readObject} from './storage';

type Job={object_key:string;owner_id:string;item_id:string;attempts:number;claim_id:string;bytes:string};
export async function claimMedia(db:Pool):Promise<Job|undefined>{
  await db.query("UPDATE media_jobs SET status='failed',claim_id=NULL,lease_until=NULL WHERE status='running' AND lease_until<=now() AND attempts>=3");
  const result=await db.query<Job>(`WITH picked AS (
    SELECT j.object_key FROM media_jobs j LEFT JOIN media_preferences p ON p.owner_id=j.owner_id
    WHERE j.attempts<3 AND j.available_at<=now() AND
     (j.status='queued' OR (j.status='running' AND j.lease_until<=now())) AND
     (j.priority=0 OR NOT COALESCE(p.backfill_paused,false))
    ORDER BY j.priority,j.available_at,j.object_key LIMIT 1 FOR UPDATE OF j SKIP LOCKED
  ) UPDATE media_jobs j SET status='running',attempts=j.attempts+1,claim_id=$1,lease_until=now()+interval '5 minutes'
    FROM picked,drive_file_versions v WHERE j.object_key=picked.object_key AND v.object_key=j.object_key
    RETURNING j.object_key,j.owner_id,j.item_id,j.attempts,j.claim_id,v.bytes`,[randomUUID()]);
  return result.rows[0];
}
export async function processMedia(db:Pool,job:Job){
  try{
    const bytes=Number(job.bytes);
    if(!Number.isSafeInteger(bytes)||bytes<1||bytes>maxMediaBytes)throw new Error('Unsupported image');
    const object=await readObject(job.object_key);
    if(!object.Body||object.ContentLength!==bytes)throw new Error('Object unavailable');
    const chunks:Buffer[]=[];let length=0;
    for await(const chunk of object.Body as AsyncIterable<Uint8Array>){
      length+=chunk.byteLength;
      if(length>bytes)throw new Error('Object length changed');
      chunks.push(Buffer.from(chunk));
    }
    if(length!==bytes)throw new Error('Object length changed');
    const photo=await derivePhoto(Buffer.concat(chunks,length));
    const tx=await db.connect();
    try{
      await tx.query('BEGIN');
      const lease=await tx.query("SELECT 1 FROM media_jobs WHERE object_key=$1 AND claim_id=$2 AND status='running' AND lease_until>now() FOR UPDATE",[job.object_key,job.claim_id]);
      if(lease.rowCount){
        await tx.query(`INSERT INTO photo_metadata(owner_id,object_key,digest,captured_at,latitude,longitude,camera,width,height)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(object_key) DO NOTHING`,[job.owner_id,job.object_key,photo.digest,photo.captured,photo.latitude,photo.longitude,photo.camera,photo.width,photo.height]);
        await tx.query(`INSERT INTO photo_derivatives(owner_id,object_key,small,large,color,blurhash) VALUES($1,$2,$3,$4,$5,$6)
          ON CONFLICT(object_key) DO UPDATE SET small=EXCLUDED.small,large=EXCLUDED.large,color=EXCLUDED.color,blurhash=EXCLUDED.blurhash`,[job.owner_id,job.object_key,photo.small,photo.large,photo.color,photo.blurhash]);
        await tx.query("UPDATE media_jobs SET status='ready',claim_id=NULL,lease_until=NULL WHERE object_key=$1 AND claim_id=$2",[job.object_key,job.claim_id]);
      }
      await tx.query('COMMIT');
    }catch(error){await tx.query('ROLLBACK');throw error;}finally{tx.release();}
  }catch{
    // A stale worker cannot modify a newly claimed job. Never log filenames or content.
    await db.query(`UPDATE media_jobs SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,
      claim_id=NULL,lease_until=NULL,available_at=now()+(power(2,attempts)*interval '5 seconds') WHERE object_key=$1 AND claim_id=$2`,[job.object_key,job.claim_id]);
  }
}
export async function mediaStatus(db:Pool,owner:string){
  const [jobs,prefs]=await Promise.all([
    db.query<{status:string;count:string}>('SELECT status,count(*) FROM media_jobs WHERE owner_id=$1 GROUP BY status',[owner]),
    db.query<{backfill_paused:boolean}>('SELECT backfill_paused FROM media_preferences WHERE owner_id=$1',[owner]),
  ]);
  return {counts:Object.fromEntries(jobs.rows.map(row=>[row.status,Number(row.count)])),paused:prefs.rows[0]?.backfill_paused??false};
}
export async function backfillMedia(db:Pool,owner:string){
  const result=await db.query(`WITH RECURSIVE visible AS (
    SELECT id,kind,name,object_key,bytes FROM drive_items WHERE owner_id=$1 AND parent_id IS NULL AND trashed_at IS NULL
    UNION ALL SELECT d.id,d.kind,d.name,d.object_key,d.bytes FROM drive_items d JOIN visible v ON d.parent_id=v.id
    WHERE d.owner_id=$1 AND d.trashed_at IS NULL
  ) INSERT INTO media_jobs(object_key,owner_id,item_id,priority)
    SELECT v.object_key,$1,v.id,1 FROM visible v JOIN drive_file_versions f ON f.object_key=v.object_key
    WHERE v.kind='file' AND lower(v.name) ~ '[.](jpg|jpeg|png|webp|gif)$' AND v.bytes BETWEEN 1 AND 33554432
      AND NOT EXISTS(SELECT 1 FROM media_jobs j WHERE j.object_key=v.object_key)
    ORDER BY v.id LIMIT 100 ON CONFLICT DO NOTHING`,[owner]);
  return {queued:result.rowCount??0};
}
