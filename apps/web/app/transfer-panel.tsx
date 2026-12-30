'use client';
import {useWorkspaceText} from './workspace-language';

import {useState, useRef} from 'react';
import {request} from './api';
import {transmit, type PendingUpload} from './upload';

type Task = {file:File; parent:string|null; session?:PendingUpload; stop:boolean; status:string; percent:number; error?:string};
export function useTransfers(refresh:()=>void) {
  const queue=useRef<Task[]>([]);
  const working=useRef(false);
  const [jobs,setJobs]=useState<Task[]>([]);
  function paint(){setJobs(queue.current.map(job=>({...job})))}
  async function run(){
    if(working.current)return;
    working.current=true;
    try{
      for(;;){
        const job=queue.current.find(item=>item.status==='Queued');
        if(!job)break;
        job.status='Uploading';
        job.error=undefined;
        paint();
        try{
          const {file,parent}=job;
          if(!job.session){
            const data=await request<{id:string;partBytes:number}>('drive/uploads','POST',{name:file.name,bytes:file.size,parent});
            job.session={...data,name:file.name.normalize('NFC').trim(),parent_id:parent,bytes:String(file.size),parts:[]};
          }else{
            const sessions=await request<(PendingUpload&{completed_item?:string|null})[]>('drive/uploads?id='+encodeURIComponent(job.session.id));
            const saved=sessions.find(x=>x.id===job.session?.id);
            if(!saved)throw new Error('Session unavailable. Check Drive before uploading again.');
            if(saved.completed_item){
              job.status='Complete';job.percent=100;paint();refresh();
              setTimeout(()=>{queue.current=queue.current.filter(item=>item!==job);paint()},1200);
              continue;
            }
            job.session=saved;
          }
          await transmit(file,job.session,p=>{job.percent=p;paint()},()=>job.stop);
          if(job.stop)throw new Error('Paused');
          job.status='Finishing';paint();
          await request('drive/uploads/'+job.session.id+'/complete','POST');
          job.status='Complete';job.percent=100;
          setTimeout(()=>{queue.current=queue.current.filter(item=>item!==job);paint()},1200);
        }catch(error){
          job.status=job.stop?'Paused':'Failed';
          if(!job.stop)job.error=error instanceof Error?error.message:'Transfer failed';
        }
        paint();refresh();
      }
    }finally{working.current=false}
  }
  function enqueue(files:File[],parent:string|null){
    queue.current.push(...files.map(file=>({file,parent,stop:false,status:'Queued',percent:0})));
    paint();void run();
  }
  function clear(){
    queue.current.forEach(job=>{job.stop=true});
    queue.current=[];paint();
  }
  function update(index:number,command:string){
    const job=queue.current[index];
    if(!job)return;
    if(command==='close')queue.current.splice(index,1);
    else if(command==='pause'){job.stop=true;if(job.status==='Queued')job.status='Paused'}
    else{job.status='Queued';job.stop=false;void run()}
    paint();
  }
  return {jobs,enqueue,clear,update};
}

export function TransferPanel({jobs,update}:Pick<ReturnType<typeof useTransfers>,'jobs'|'update'>){
  const tr=useWorkspaceText();
  const [fold,setFold]=useState(false);
  if(!jobs.length)return null;
  return <aside className="transfers panel" aria-label={tr("Upload queue")}>
    <button aria-expanded={!fold} onClick={()=>setFold(!fold)}>{tr("Uploads ·")}{" "}{jobs.filter(j=>j.status==='Complete').length}/{jobs.length} {fold?'＋':'−'}</button>
    {!fold && jobs.map((job,i)=><div key={i}>
      <strong>{job.file.name}</strong>
      <progress aria-label={job.file.name} value={job.percent} max={100}/>
      <small role="status">{job.error || job.status} · {job.percent}%</small>
      {['Uploading','Queued'].includes(job.status) ? <button onClick={()=>update(i,'pause')}>{job.stop?'Pausing…':'Pause'}</button> :
        job.status!=='Finishing' && <>
          {job.status!=='Complete' && <button onClick={()=>update(i,'start')}>{job.status==='Paused'?'Resume':'Retry'}</button>}
          <button aria-label={'Dismiss '+job.file.name} onClick={()=>update(i,'close')}>×</button>
        </>}
    </div>)}
  </aside>
}
