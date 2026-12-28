'use client';
import {useWorkspaceText} from './workspace-language';
import {useCallback,useEffect,useState} from 'react';
import {request} from './api';

type Snapshot={id:string;time:string};
type Operation={id:string;action:string;status:string;requestedAt:string;finishedAt:string|null;result:Snapshot[]|null};
type HostState={connected:boolean;backup:boolean;recover:boolean;update:boolean;alerts:boolean;scheduled:boolean;lastSeen:string|null;operations:Operation[]};
const labels:Record<string,string>={backup:'Backup',check:'Repository check',snapshots:'Refresh snapshots',recover:'Restore to new folder',update:'Prepared update','test-alerts':'Test health alerts'};
export function HostOperations(){
  const tr=useWorkspaceText();
  const [state,setState]=useState<HostState>();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [snapshot,setSnapshot]=useState('');
  const [selective,setSelective]=useState(false);
  const [versions,setVersions]=useState('');
  const refresh=useCallback(()=>request<HostState>('admin/host-operations').then(setState).catch(()=>setMessage('Host operation status unavailable.')),[]);
  useEffect(()=>{void refresh();const timer=setInterval(()=>void refresh(),10000);return()=>clearInterval(timer);},[refresh]);
  const active=state?.operations.some(op=>op.status==='queued'||op.status==='running')??false;
  const snapshots=state?.operations.find(op=>op.action==='snapshots'&&op.status==='success')?.result??[];
  const available=!!state?.connected&&!active&&!busy;
  async function operate(action:string){
    if(action==='recover'&&!window.confirm('Extract a verified recovery copy into a new host folder? Live data stays unchanged.'))return;
    if(action==='update'&&!window.confirm('Start the locally prepared update? Service may be unavailable while backup and health verification run.'))return;
    const objects=selective?versions.split(/[\s,]+/).map(v=>v.trim()).filter(Boolean):undefined;
    setBusy(true);setMessage('');
    try{
      await request('admin/host-operations','POST',{action,...(action==='recover'?{snapshot,objects,confirm:true}:action==='update'?{confirm:true}:{})});
      setMessage('Queued for the configured host service.');await refresh();
    }catch(e){setMessage(e instanceof Error?e.message:'Unable to queue the operation.');}
    finally{setBusy(false);}
  }
  async function schedule(enabled:boolean){
    setBusy(true);setMessage('');
    try{await request('admin/backup-schedule','PUT',{enabled});await refresh();}
    catch(e){setMessage(e instanceof Error?e.message:'Schedule not saved.');}
    finally{setBusy(false);}
  }
  return <section className="panel rounded-xl p-4 grid gap-3" aria-labelledby="host-backup-title">
    <h3 id="host-backup-title" className="font-semibold">{tr("Backup and recovery")}</h3>
    <p role="status">{state?.connected?'Host service connected':state?'Host service not connected. Configure it locally using the backup guide.':'Loading host status…'}</p>
    <p>{tr("Backup destination and credentials are managed on your host. Restore creates a new verified folder, not an overwrite of your live server.")}</p>
    <label><input type="checkbox" checked={state?.scheduled??false} disabled={busy||(!state?.scheduled&&(!state?.connected||!state.backup))} onChange={e=>void schedule(e.target.checked)}/>{" "}{tr("Automatic daily backup and weekly repository check")}</label>
    <div className="flex flex-wrap gap-2">
      <button disabled={!available||!state?.backup} onClick={()=>void operate('backup')}>{tr("Back up now")}</button>
      <button disabled={!available||!state?.backup} onClick={()=>void operate('check')}>{tr("Check repository")}</button>
      <button disabled={!available||!state?.backup} onClick={()=>void operate('snapshots')}>{tr("Refresh snapshots")}</button>
    </div>
    <details><summary>{tr("Restore a verified copy")}</summary>
      <label className="grid">{tr("Snapshot")}<select aria-label={tr("Snapshot")} value={snapshot} onChange={e=>setSnapshot(e.target.value)}><option value="">{tr("Choose snapshot")}</option>{snapshots.map(row=><option key={row.id} value={row.id}>{new Date(row.time).toLocaleString()} · {row.id.slice(0,12)}</option>)}</select></label>
      <label><input type="checkbox" checked={selective} onChange={e=>setSelective(e.target.checked)}/>{" "}{tr("Export selected file versions instead of full workspace")}</label>
      {selective&&<label className="grid">{tr("File version IDs from the snapshot catalog (comma-separated)")}<textarea value={versions} maxLength={3800} onChange={e=>setVersions(e.target.value)} rows={3}/></label>}
      <button disabled={!available||!state?.recover||!snapshot||(selective&&!versions.trim())} onClick={()=>void operate('recover')}>{tr("Restore into new folder")}</button>
    </details>
    <details><summary>{tr("Health notifications")}</summary>
      <p>{tr("Configure Telegram, email or webhook privately on the host. This button sends a real test through configured providers.")}</p>
      <button disabled={!available||!state?.alerts} onClick={()=>void operate('test-alerts')}>{tr("Send test alert")}</button>
    </details>
    <details><summary>{tr("Safe update")}</summary>
      <p>{tr("Use only a candidate prepared and authorized on the host. The updater verifies a separate recovery copy before replacing the running service.")}</p>
      <button disabled={!available||!state?.update} onClick={()=>void operate('update')}>{tr("Run prepared update")}</button>
    </details>
    {message&&<p role="status">{message}</p>}
    <ul aria-label={tr("Recent host operations")}>{state?.operations.slice(0,8).map(op=><li key={op.id}>{labels[op.action]??op.action} · {op.status.replaceAll('_',' ')} · {new Date(op.requestedAt).toLocaleString()}</li>)}</ul>
  </section>;
}
