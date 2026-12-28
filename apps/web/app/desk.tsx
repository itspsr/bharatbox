'use client';
import {useWorkspaceText} from './workspace-language';
import {useEffect,useRef,useState} from 'react';
import {type Item,driveFilePath} from './drive-model';
import {DriveDialog} from './drive-dialog';
import {request} from './api';

export function Mode(){
  const tr=useWorkspaceText();
  const [dark,setDark]=useState(false);
  useEffect(()=>{
    let value=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
    try{value=localStorage.getItem('bb-theme')||value}catch{/* storage unavailable */}
    document.documentElement.dataset.mode=value;
    const id=requestAnimationFrame(()=>setDark(value==='dark'));
    return ()=>cancelAnimationFrame(id);
  },[]);
  return <button aria-label={tr("Dark mode")} aria-pressed={dark} onClick={()=>{
    const mode=dark?'light':'dark';
    document.documentElement.dataset.mode=mode;
    try{localStorage.setItem('bb-theme',mode)}catch{/* storage unavailable */}setDark(!dark);
  }}>{dark?'☀':'☾'}</button>;
}

export function ItemMenu({x,y,item,close,choose}:{x:number;y:number;item:Item;close:()=>void;choose:(key:string)=>void}){
  const tr=useWorkspaceText();
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  const file=item.kind==='file';
  return <dialog ref={ref} className="bb-context panel" aria-label={'Actions for '+item.name} style={{left:Math.max(4,Math.min(x,innerWidth-226)),top:Math.max(4,Math.min(y,innerHeight-440))}}
    onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}
    onKeyDown={e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();
      const nodes=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a,button'));
      nodes[(nodes.indexOf(document.activeElement as HTMLElement)+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length].focus();
    }}>
    <button onClick={()=>choose('open')}>{tr("Open")}</button>
    {file&&<a href={'/api/'+driveFilePath(item)} download onClick={close}>Download</a>}
    {Object.entries({share:'Share',star:item.starred?'Remove star':'Add star',rename:'Rename',move:'Move',copy:'Make a copy',versions:'Versions',details:'Details',trash:'Move to trash'}).map(([k,v])=>
      (!file&&['share','copy','versions'].includes(k))?null:<button key={k} onClick={()=>choose(k)}>{v}</button>)}
    <button onClick={close}>Close</button>
  </dialog>
}

export function Info({item,close,versions}:{item:Item;close:()=>void;versions:()=>void}){
  const tr=useWorkspaceText();
  const [history,setHistory]=useState<{created_at:string;bytes:string}[]>();
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(item.kind==='file')request<{created_at:string;bytes:string}[]>(driveFilePath(item)+'/versions').then(setHistory).catch(()=>setFailed(true));
  },[item]);
  return <DriveDialog title={item.name} onClose={close}>
    <div className="info-drawer">
      <p>{item.kind==='file'?Number(item.bytes).toLocaleString()+' bytes':'Folder'}</p>
      <p>Modified · {item.modified_at?new Date(item.modified_at).toLocaleString():'Unknown'}</p>
      {item.kind==='file'&&<><h4>{tr("Version history")}</h4>
        {failed?'History unavailable':history?.map((v,i)=><p key={i}>{new Date(v.created_at).toLocaleString()} · {v.bytes} bytes</p>)??'Loading…'}
        <button className="primary" onClick={versions}>{tr("Manage versions")}</button></>}
    </div>
  </DriveDialog>;
}
