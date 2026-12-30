'use client';
import {useWorkspaceText} from './workspace-language';
import {DriveHealth} from './drive-health';
import {HostOperations} from './host-operations';
import {HealthWarnings,ActivityPolicy} from './activity-policy';
import {useState} from 'react';
import {request} from './api';
import {activityCsv,type ActivityRecord} from './activity-export';
type Volume={totalBytes:string;freeBytes:string;low:boolean};
type Thresholds={freePercent:number;backupDays:number;queueMinutes:number;smartTemperature:number};
type Report={update?:{state:string;installed:string|null;latest:string|null;stale:boolean;checkedAt:string}|null;policy:Thresholds;alerts?:string[];videos:{ready:number;queued:number;failed:number;missing:number;active:number[]|null};version:string;uptimeSeconds:number;database:{reachable:boolean;bytes:string;integrity:{status:string;checkedAt:string;stale:boolean}|null};containerVolume:Volume|null;dataVolume:Volume|null;media:Record<string,number>;pendingUploads:number;smart:{status:string;temperatureC:number|null}|null;backup:{retentionPolicy?:number[];lastRetention?:string|null;lastSuccess:string|null;lastAttempt:string|null;lastCheck:string|null;nextRun:string|null;state:string|null}|null};
const gib=(bytes:string)=>Number(bytes)/1073741824;
function VolumeStatus({name,volume}:{name:string;volume:Volume|null}){
  const tr=useWorkspaceText();
 return <div><strong>{name}</strong><p>{volume?`${gib(volume.freeBytes).toFixed(1)} GiB free of ${gib(volume.totalBytes).toFixed(1)} GiB`:'Not available on this installation'}</p>{volume?.low&&<p role="alert">{tr("Low disk space. Check storage before uploading more files.")}</p>}</div>;
}
function download(value:unknown,name:string){
 const csv=name.endsWith('.csv');
 const url=URL.createObjectURL(new Blob([csv?activityCsv(value as ActivityRecord[]):JSON.stringify(value,null,2)],{type:csv?'text/csv;charset=utf-8':'application/json'}));
 const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function AdminHealth(){
  const tr=useWorkspaceText();
 const [saver,setSaver]=useState(false);
 const [data,setData]=useState<Report>();
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function refresh(){setBusy(true);setError('');try{
    const [report,quality]=await Promise.all([request<Report>('admin/health'),request<{enabled:boolean}>('videos/space-saver')]);
    setData(report);setSaver(quality.enabled);
 }catch{setError('Health report unavailable.');}finally{setBusy(false);}}
 return <section className="grid gap-3 panel rounded-xl p-4 my-5" aria-labelledby="health-heading">
   <h3 id="health-heading" className="font-semibold text-lg">{tr("Server health")}</h3>
   <p>{tr("Read-only metrics. Unavailable host readings are not estimates.")}</p>
   <button className="primary justify-self-start" disabled={busy} onClick={()=>void refresh()}>{data?'Refresh health':'Load health'}</button>
   {error&&<p role="alert">{error}</p>}
   {data&&<>
    <DriveHealth reading={data.smart} diskAlert={data.alerts?.includes('disk')??false} threshold={data.policy.smartTemperature}/>
    <HealthWarnings alerts={(data.alerts??[]).filter(code=>code!=='disk')} freePercent={data.policy.freePercent}/>
    <details><summary>{tr("Alert thresholds")}</summary>
      <form key={JSON.stringify(data.policy)} className="grid gap-2" onSubmit={async event=>{
        event.preventDefault();const fields=new FormData(event.currentTarget);
        setBusy(true);setError('');
        try{await request('admin/health-policy','PUT',Object.fromEntries(['freePercent','backupDays','queueMinutes','smartTemperature'].map(key=>[key,Number(fields.get(key))])));await refresh();}
        catch{setError('Could not save thresholds.');}finally{setBusy(false);}
      }}>
       <label>{tr("Low disk space (% free)")}{" "}<input required type="number" name="freePercent" min="1" max="50" defaultValue={data.policy.freePercent}/></label>
       <label>{tr("Backup overdue (days)")} <input required type="number" name="backupDays" min="1" max="90" defaultValue={data.policy.backupDays}/></label>
       <label>{tr("Queued job overdue (minutes)")} <input required type="number" name="queueMinutes" min="5" max="1440" defaultValue={data.policy.queueMinutes}/></label>
       <label>{tr("Drive temperature warning (°C)")}{" "}<input required type="number" name="smartTemperature" min="35" max="80" defaultValue={data.policy.smartTemperature}/></label>
       <button disabled={busy}>{tr("Save thresholds")}</button>
      </form></details><ActivityPolicy/><HostOperations/>
      <div className="grid gap-3 sm:grid-cols-2"><VolumeStatus name="App container filesystem" volume={data.containerVolume}/><VolumeStatus name="Data volume" volume={data.dataVolume}/>
       <div><strong>{tr("Update check")}</strong><p>{data.update?data.update.state+' · '+(data.update.installed??'Unknown')+' → '+(data.update.latest??'Unknown')+(data.update.stale?' (stale)':''):'Not configured'}</p>{data.update&&<p>{new Date(data.update.checkedAt).toLocaleString()} · Notify only</p>}</div>
       <div><strong>{tr("Database")}</strong><p>{data.database.reachable?'Reachable':'Unavailable'} · {(Number(data.database.bytes)/1048576).toFixed(1)} MiB</p><p>Integrity check: {data.database.integrity?data.database.integrity.status+' · '+new Date(data.database.integrity.checkedAt).toLocaleString()+(data.database.integrity.stale?' (stale)':''):'Not configured or no report'}</p></div>
       <div><strong>{tr("Background jobs")}</strong><p>{data.media.queued??0}{" "}{tr("queued ·")}{" "}{data.media.running??0} active · {data.media.failed??0}{" "}{tr("failed")}</p><p>{data.pendingUploads} pending uploads</p></div>
       <div><strong>{tr("Video previews")}</strong>
        <p>{data.videos.ready} ready · {data.videos.queued} waiting · {data.videos.failed}{" "}{tr("failed")}</p>
        {data.videos.active?.map((percent,i)=><p key={i}>{tr("Encoding")}{" "}<progress value={percent} max={100} aria-label={tr("Video encoding")} /> {percent}%</p>)}
        {data.videos.missing>0&&<p role="alert">{tr("The video worker needs FFmpeg and FFprobe. Originals remain available.")}</p>}
        <label><input type="checkbox" checked={saver} disabled={busy} onChange={async event=>{
          const enabled=event.target.checked;
          setBusy(true);setError('');
          try{await request('videos/space-saver','PUT',{enabled});setSaver(enabled);}
          catch{setError('Could not change video quality.');}finally{setBusy(false);}
        }}/>{" "}{tr("Space Saver for my next previews (480 px). Originals stay unchanged.")}</label>
       </div>
       <div><strong>{tr("Workspace backup")}</strong><p>{data.backup?.lastSuccess?'Last success: '+new Date(data.backup.lastSuccess).toLocaleString():'No verified successful backup'}</p>
        {data.backup?.state&&<p>{tr("Schedule status:")}{" "}{data.backup.state}</p>}
        {data.backup?.lastAttempt&&<p>{tr("Last attempt:")}{" "}{new Date(data.backup.lastAttempt).toLocaleString()}</p>}
        {data.backup?.nextRun&&<p>{tr("Next due:")}{" "}{new Date(data.backup.nextRun).toLocaleString()}</p>}
        {data.backup?.lastCheck&&<p>{tr("Repository checked:")}{" "}{new Date(data.backup.lastCheck).toLocaleString()}</p>}
        {data.backup?.retentionPolicy&&<p>{tr("Retention:")}{" "}{data.backup.retentionPolicy.join(' / ')}{" "}{tr("daily / weekly / monthly snapshots")}{data.backup.lastRetention?' · '+new Date(data.backup.lastRetention).toLocaleDateString():''}</p>}
       </div>
       <div><strong>{tr("Version and uptime")}</strong><p>{data.version} · {Math.floor(data.uptimeSeconds/60)} min</p></div>
      </div>
      <button onClick={()=>download(data,'bharatbox-health.json')}>{tr("Download health report")}</button>
      <button onClick={()=>void request('admin/activity').then(value=>download(value,'bharatbox-activity.json')).catch(()=>setError('Activity export unavailable.'))}>{tr("Export recent activity (JSON)")}</button>
      <button onClick={()=>void request<ActivityRecord[]>('admin/activity').then(value=>download(value,'bharatbox-activity.csv')).catch(()=>setError('Activity export unavailable.'))}>{tr("Export recent activity (CSV)")}</button>
   </>}
 </section>;
}
