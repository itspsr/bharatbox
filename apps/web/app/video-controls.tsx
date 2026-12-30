'use client';
import {useWorkspaceText} from './workspace-language';

import {useEffect,useState} from 'react';
import {request} from './api';

type Job={status:'unavailable'|'queued'|'running'|'ready'|'failed';progress?:number;failure_code?:string|null;duration?:number;width?:number;height?:number;space_saver?:boolean};
export function VideoControls({id}:{id:string}){
  const tr=useWorkspaceText();
  const [job,setJob]=useState<Job>();
  const [preview,setPreview]=useState(false);
  const [message,setMessage]=useState('');
  const [stopped,setStopped]=useState(false);
  const path='videos/'+id+'/';
  useEffect(()=>{
    if(stopped)return;
    let live=true;
    let timer:ReturnType<typeof setTimeout>;
    async function refresh(){
      try{
        const value=await request<Job>(path+'job');
        if(!live)return;
        setJob(value);
        if(value.status==='queued'||value.status==='running')timer=setTimeout(refresh,3000);
      }catch{
        if(live)setMessage('Could not check preview status.');
      }
    }
    void refresh();
    return ()=>{live=false;clearTimeout(timer);};
  },[path,stopped]);
  const ready=job?.status==='ready';
  return <>
    <video controls playsInline poster={ready?'/api/'+path+'poster':undefined} preload="metadata"
      style={{width:'100%',maxHeight:'65vh'}}
      src={preview?'/api/'+path+'preview':'/api/drive/files/'+id+'/video'}/>
    {ready&&<div>
      <button onClick={()=>setPreview(!preview)}>{preview?'Play original':'Play smaller preview'}</button>
      <p>{job.width} × {job.height} · {Math.ceil(job.duration??0)} s original · {job.space_saver?'Space Saver':'Standard'}{" "}{tr("preview")}</p>
    </div>}
    {!stopped&&(job?.status==='queued'||job?.status==='running')&&<div>
      <span role="status">{job.status==='queued'?'Preview queued':'Making preview '+job.progress+'%'}</span>
      <button onClick={()=>void request(path+'job','DELETE').then(()=>{
        setStopped(true);setMessage('Preview cancelled. Original kept.');
      }).catch(()=>setMessage('Could not cancel. Reopen the video to check its status.'))}>{tr("Cancel preview")}</button>
    </div>}
    {job?.status==='failed'&&<p>{job.failure_code==='missing_tool'?'Preview unavailable: the server needs FFmpeg and FFprobe. Download the original or ask your administrator to check the worker.':'Preview unavailable. Download the original to watch it offline.'}</p>}
    {message&&<p role="status">{message}</p>}
  </>;
}
