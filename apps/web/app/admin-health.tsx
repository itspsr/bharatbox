'use client';
import {HostOperations} from './host-operations';
import {HealthWarnings,ActivityPolicy} from './activity-policy';
import {useState} from 'react';
import {request} from './api';
import {activityCsv,type ActivityRecord} from './activity-export';
type Volume={totalBytes:string;freeBytes:string;low:boolean};
type Report={alerts?:string[];videos:{ready:number;queued:number;failed:number;missing:number;active:number[]|null};version:string;uptimeSeconds:number;database:{reachable:boolean;bytes:string};containerVolume:Volume|null;dataVolume:Volume|null;media:Record<string,number>;pendingUploads:number;smart:{status:string;temperatureC:number|null}|null;backup:{lastSuccess:string|null;lastAttempt:string|null;lastCheck:string|null;nextRun:string|null;state:string|null}|null};
const gib=(bytes:string)=>Number(bytes)/1073741824;
function VolumeStatus({name,volume}:{name:string;volume:Volume|null}){
 return <div><strong>{name}</strong><p>{volume?`${gib(volume.freeBytes).toFixed(1)} GiB free of ${gib(volume.totalBytes).toFixed(1)} GiB`:'Not available on this installation'}</p>{volume?.low&&<p role="alert">Low disk space. Check storage before uploading more files.</p>}</div>;
}
function download(value:unknown,name:string){
 const csv=name.endsWith('.csv');
 const url=URL.createObjectURL(new Blob([csv?activityCsv(value as ActivityRecord[]):JSON.stringify(value,null,2)],{type:csv?'text/csv;charset=utf-8':'application/json'}));
 const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function AdminHealth(){
 const [saver,setSaver]=useState(false);
 const [data,setData]=useState<Report>();
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function refresh(){setBusy(true);setError('');try{
    const [report,quality]=await Promise.all([request<Report>('admin/health'),request<{enabled:boolean}>('videos/space-saver')]);
    setData(report);setSaver(quality.enabled);
 }catch{setError('Health report unavailable.');}finally{setBusy(false);}}
 return <section className="grid gap-3 panel rounded-xl p-4 my-5" aria-labelledby="health-heading">
   <h3 id="health-heading" className="font-semibold text-lg">Server health</h3>
   <p>Read-only metrics. Unavailable host readings are not estimates.</p>
   <button className="primary justify-self-start" disabled={busy} onClick={()=>void refresh()}>{data?'Refresh health':'Load health'}</button>
   {error&&<p role="alert">{error}</p>}
   {data&&<>
    <HealthWarnings alerts={data.alerts??[]}></HealthWarnings><ActivityPolicy/><HostOperations/>
      <div className="grid gap-3 sm:grid-cols-2"><VolumeStatus name="App container filesystem" volume={data.containerVolume}/><VolumeStatus name="Data volume" volume={data.dataVolume}/>
       <div><strong>Database</strong><p>{data.database.reachable?'Reachable':'Unavailable'} · {(Number(data.database.bytes)/1048576).toFixed(1)} MiB</p></div>
       <div><strong>Background jobs</strong><p>{data.media.queued??0} queued · {data.media.running??0} active · {data.media.failed??0} failed</p><p>{data.pendingUploads} pending uploads</p></div>
       <div><strong>Video previews</strong>
        <p>{data.videos.ready} ready · {data.videos.queued} waiting · {data.videos.failed} failed</p>
        {data.videos.active?.map((percent,i)=><p key={i}>Encoding <progress value={percent} max={100} aria-label="Video encoding" /> {percent}%</p>)}
        {data.videos.missing>0&&<p role="alert">The video worker needs FFmpeg and FFprobe. Originals remain available.</p>}
        <label><input type="checkbox" checked={saver} disabled={busy} onChange={async event=>{
          const enabled=event.target.checked;
          setBusy(true);setError('');
          try{await request('videos/space-saver','PUT',{enabled});setSaver(enabled);}
          catch{setError('Could not change video quality.');}finally{setBusy(false);}
        }}/> Space Saver for my next previews (480 px). Originals stay unchanged.</label>
       </div>
       <div><strong>SMART</strong><p>{data.smart?data.smart.status+(data.smart.temperatureC!==null?' · '+data.smart.temperatureC+'°C':''):'Not configured'}</p></div>
       <div><strong>Workspace backup</strong><p>{data.backup?.lastSuccess?'Last success: '+new Date(data.backup.lastSuccess).toLocaleString():'No verified successful backup'}</p>
        {data.backup?.state&&<p>Schedule status: {data.backup.state}</p>}
        {data.backup?.lastAttempt&&<p>Last attempt: {new Date(data.backup.lastAttempt).toLocaleString()}</p>}
        {data.backup?.nextRun&&<p>Next due: {new Date(data.backup.nextRun).toLocaleString()}</p>}
        {data.backup?.lastCheck&&<p>Repository checked: {new Date(data.backup.lastCheck).toLocaleString()}</p>}
       </div>
       <div><strong>Version and uptime</strong><p>{data.version} · {Math.floor(data.uptimeSeconds/60)} min</p></div>
      </div>
      <button onClick={()=>download(data,'bharatbox-health.json')}>Download health report</button>
      <button onClick={()=>void request('admin/activity').then(value=>download(value,'bharatbox-activity.json')).catch(()=>setError('Activity export unavailable.'))}>Export recent activity (JSON)</button>
      <button onClick={()=>void request<ActivityRecord[]>('admin/activity').then(value=>download(value,'bharatbox-activity.csv')).catch(()=>setError('Activity export unavailable.'))}>Export recent activity (CSV)</button>
   </>}
 </section>;
}
