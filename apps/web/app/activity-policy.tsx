'use client';
import {useWorkspaceText} from './workspace-language';
import {useEffect,useState} from 'react';
import {request} from './api';
import {activityCsv,type ActivityRecord} from './activity-export';

type Policy={disabled?:boolean;days?:number;count?:number;prune?:{days:number;count:number}|null};
const labels:Record<string,string>={
  space:'Storage below configured free-space threshold. Check the destination before uploading.',
  disk:'Drive warning. Make an independent backup now.',
  backup:'Backup is overdue. Check the drive and last successful run.',
  queue:'Media processing is overdue. Check your worker.',
  available:'An update is available. Check your backup first.',
  database:'The database check reported a problem. Stop changes and check your recovery copy.'
};
export function HealthWarnings({alerts,freePercent=10}:{alerts:string[];freePercent?:number}){
  return alerts.map(code=><p role="alert" key={code}>{code==='space'?`Storage below ${freePercent}% free. Check the destination before uploading.`:labels[code]??'Check server health.'}</p>);
}
export function ActivityPolicy(){
  const tr=useWorkspaceText();
  const [policy,setPolicy]=useState<Policy>();
  const [notice,setNotice]=useState('');
  const [after,setAfter]=useState('0');
  const [exported,setExported]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;
    request<Policy>('admin/retention').then(p=>{if(active)setPolicy(p);}).catch(()=>{if(active)setNotice('Retention unavailable.');});
    return ()=>{active=false;};
  },[]);
  async function save(p:Policy){
    try{setPolicy(await request<Policy>('admin/retention','PUT',p));setNotice('Settings saved.');}
    catch{setNotice('Could not save. Check your limits and retry.');}
  }
  async function archive(format:'csv'|'json'){
    setBusy(true);
    try{
      const items=await request<(ActivityRecord & {sequence:string})[]>('admin/archive?after='+after);
      const last=items.at(-1);
      if(!last){setAfter('0');setNotice('No further archived records. Next export starts at the beginning.');return;}
      const csv=format==='csv';
      const url=URL.createObjectURL(new Blob([csv?activityCsv(items):JSON.stringify(items)],{type:csv?'text/csv;charset=utf-8':'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='activity-'+last.sequence+'.'+format;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setAfter(last.sequence);setExported(items.map(item=>item.sequence));setNotice('Export requested. Verify the saved file before confirming this page.');
    }catch{setNotice('Export failed. Please retry.');}finally{setBusy(false);}
  }
  async function acknowledge(){
    setBusy(true);
    try{
      await request('admin/archive/confirm','POST',{sequences:exported});
      setExported([]);setNotice('Export confirmed. This page is eligible for configured pruning.');
    }catch{setNotice('Confirmation failed. No new deletion authorization was recorded.');}finally{setBusy(false);}
  }
  return <details><summary>{tr("Activity retention")}</summary>
    <p>{tr("Each hour, move up to 2,000 older records to a separate archive in this database. Either limit triggers archival. Archived records are retained unless you enable pruning and confirm the downloaded export. Unconfirmed records are never pruned.")}</p>
    {policy&&<form key={JSON.stringify(policy)} onSubmit={e=>{
      e.preventDefault();const fields=new FormData(e.currentTarget);
      void save({days:Number(fields.get('days')),count:Number(fields.get('count')),prune:fields.has('prune')?{days:Number(fields.get('pruneDays')),count:Number(fields.get('pruneCount'))}:null});
    }}>
      <p>{policy.disabled?'Automatic archive off':'Automatic archive on'}</p>
      <label>{tr("Days")}{" "}<input name="days" type="number" min="1" max="3650" required defaultValue={policy.days??90}/></label>
      <label>{tr("Recent records")}{" "}<input name="count" type="number" min="100" max="10000000" required defaultValue={policy.count??10000}/></label>
      <label><input name="prune" type="checkbox" defaultChecked={!!policy.prune}/>{" "}{tr("Permanently remove exported records when an archive limit is exceeded")}</label>
      <label>{tr("Archive days")}{" "}<input name="pruneDays" type="number" min="1" max="3650" required defaultValue={policy.prune?.days??365}/></label>
      <label>{tr("Archive records")}{" "}<input name="pruneCount" type="number" min="100" max="10000000" required defaultValue={policy.prune?.count??100000}/></label>
      <button type="submit">{tr("Save limits")}</button>
      <button type="button" onClick={()=>void save({disabled:true})}>{tr("Turn off")}</button>
    </form>}
    <button type="button" disabled={busy||exported.length>0} onClick={()=>void archive('json')}>{tr("Export next archived page (JSON)")}</button>
    <button type="button" disabled={busy||exported.length>0} onClick={()=>void archive('csv')}>{tr("Export next archived page (CSV)")}</button>
    {exported.length>0&&<><button type="button" disabled={busy} onClick={()=>void acknowledge()}>{tr("I verified my saved export — allow pruning of this page")}</button>
      <button type="button" disabled={busy} onClick={()=>{setExported([]);setAfter('0');setNotice('Page not confirmed. Restarting export; records remain protected.');}}>{tr("Do not confirm")}</button></>}
    <button type="button" disabled={busy||exported.length>0} onClick={()=>{setAfter('0');setNotice('Next export starts at the beginning.');}}>{tr("Restart export")}</button>
    <p role="status">{notice}</p>
  </details>;
}
