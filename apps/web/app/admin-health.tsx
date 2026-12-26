'use client';
import {useState} from 'react';
import {request} from './api';
type Volume={totalBytes:string;freeBytes:string;low:boolean};
type Report={version:string;uptimeSeconds:number;database:{reachable:boolean;bytes:string};containerVolume:Volume|null;dataVolume:Volume|null;media:Record<string,number>;pendingUploads:number;smart:{status:string;temperatureC:number|null}|null;backup:{lastSuccess:string}|null};
const gib=(bytes:string)=>Number(bytes)/1073741824;
function VolumeStatus({name,volume}:{name:string;volume:Volume|null}){
 return <div><strong>{name}</strong><p>{volume?`${gib(volume.freeBytes).toFixed(1)} GiB free of ${gib(volume.totalBytes).toFixed(1)} GiB`:'Not available on this installation'}</p>{volume?.low&&<p role="alert">Low disk space. Check storage before uploading more files.</p>}</div>;
}
function download(value:unknown,name:string){
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function AdminHealth(){
 const [data,setData]=useState<Report>();
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function refresh(){setBusy(true);setError('');try{setData(await request<Report>('admin/health'));}catch{setError('Health report unavailable.');}finally{setBusy(false);}}
 return <section className="grid gap-3 panel rounded-xl p-4 my-5" aria-labelledby="health-heading">
   <h3 id="health-heading" className="font-semibold text-lg">Server health</h3>
   <p>Read-only metrics. Unavailable host readings are not estimates.</p>
   <button className="primary justify-self-start" disabled={busy} onClick={()=>void refresh()}>{data?'Refresh health':'Load health'}</button>
   {error&&<p role="alert">{error}</p>}
   {data&&<>
      <div className="grid gap-3 sm:grid-cols-2"><VolumeStatus name="App container filesystem" volume={data.containerVolume}/><VolumeStatus name="Data volume" volume={data.dataVolume}/>
       <div><strong>Database</strong><p>{data.database.reachable?'Reachable':'Unavailable'} · {(Number(data.database.bytes)/1048576).toFixed(1)} MiB</p></div>
       <div><strong>Background jobs</strong><p>{data.media.queued??0} queued · {data.media.running??0} active · {data.media.failed??0} failed</p><p>{data.pendingUploads} pending uploads</p></div>
       <div><strong>SMART</strong><p>{data.smart?data.smart.status+(data.smart.temperatureC!==null?' · '+data.smart.temperatureC+'°C':''):'Not configured'}</p></div>
       <div><strong>Last backup</strong><p>{data.backup?new Date(data.backup.lastSuccess).toLocaleString():'No verified status report'}</p></div>
       <div><strong>Version and uptime</strong><p>{data.version} · {Math.floor(data.uptimeSeconds/60)} min</p></div>
      </div>
      <button onClick={()=>download(data,'bharatbox-health.json')}>Download health report</button>
      <button onClick={()=>void request('admin/activity').then(value=>download(value,'bharatbox-activity.json')).catch(()=>setError('Activity export unavailable.'))}>Export recent activity (metadata only)</button>
   </>}
 </section>;
}
