'use client';
import {useWorkspaceText} from './workspace-language';
import {useState} from 'react';
import {request} from './api';
type Credential={id:string;label:string;expiresAt:string;strictCase?:boolean};
export function WebdavSettings(){
  const tr=useWorkspaceText();
 const [keys,setKeys]=useState<Credential[]>();
 const [label,setLabel]=useState('');
 const [strictCase,setStrictCase]=useState(false);
 const [value,setValue]=useState('');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function action(work:()=>Promise<void>){setBusy(true);setError('');try{await work();}catch{setError('Could not update mobile sync.');}finally{setBusy(false);}}
 const load=async()=>setKeys(await request<Credential[]>('auth/webdav'));
 return <details className="panel rounded-xl p-4 my-4" onToggle={event=>{if(event.currentTarget.open&&!keys)void action(load);}}>
  <summary>{tr("Third-party photo backup (WebDAV beta)")}</summary>
  <p>{tr("Use a dedicated app password over HTTPS. This syncs only the Photos auto-upload folder, not your whole Drive. Phone app compatibility is untested.")}</p>
  <label>{tr("Server URL")}<input readOnly value={typeof window==='undefined'?'':location.origin+'/api/webdav/'} onFocus={e=>e.currentTarget.select()}/></label>
  {error&&<p role="alert">{error}</p>}
  <form onSubmit={e=>{e.preventDefault();void action(async()=>{const key=await request<Credential&{appPassword:string}>('auth/webdav','POST',{label,strictCase});setValue(key.appPassword);setLabel('');await load();});}}>
   <label>{tr("Device label")}<input value={label} onChange={e=>setLabel(e.target.value)} required maxLength={80}/></label><label><input type="checkbox" checked={strictCase} onChange={e=>setStrictCase(e.target.checked)}/>{" "}{tr("Match filename case exactly (optional)")}</label><button className="primary" disabled={busy}>{tr("Create app password")}</button>
  </form>
  {value&&<div><p>{tr("Save this app password now. It is shown only once and expires after 90 days.")}</p><input aria-label={tr("App password")} readOnly type="password" value={value} onFocus={e=>e.currentTarget.select()}/><button onClick={()=>{if(!navigator.clipboard){setError('Select and copy the password manually.');return;}void navigator.clipboard.writeText(value).catch(()=>setError('Select and copy the password manually.'));}}>{tr("Copy")}</button><button onClick={()=>setValue('')}>{tr("Done")}</button></div>}
  <ul>{keys?.map(key=><li key={key.id}>{key.label}{key.strictCase?" · Exact case":""} · expires {new Date(key.expiresAt).toLocaleDateString()} <button disabled={busy} onClick={()=>void action(async()=>{await request('auth/webdav/'+key.id,'DELETE');await load();})}>{tr("Revoke")}</button></li>)}</ul>
 </details>;
}
