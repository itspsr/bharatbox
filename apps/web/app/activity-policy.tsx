'use client';
import {useEffect,useState} from 'react';
import {request} from './api';
import {activityCsv,type ActivityRecord} from './activity-export';

type Policy={disabled?:boolean;days?:number;count?:number};
const labels:Record<string,string>={
  space:'Storage below 10% free. Check the destination before uploading.',
  disk:'Drive warning. Make an independent backup now.',
  backup:'Backup is overdue. Check the drive and last successful run.',
  queue:'Media processing is overdue. Check your worker.',
  available:'An update is available. Check your backup first.',
  database:'The database check reported a problem. Stop changes and check your recovery copy.'
};
export function HealthWarnings({alerts}:{alerts:string[]}){
  return alerts.map(code=><p role="alert" key={code}>{labels[code]??'Check server health.'}</p>);
}
export function ActivityPolicy(){
  const [policy,setPolicy]=useState<Policy>();
  const [notice,setNotice]=useState('');
  const [after,setAfter]=useState('0');
  useEffect(()=>{let active=true;
    request<Policy>('admin/retention').then(p=>{if(active)setPolicy(p);}).catch(()=>{if(active)setNotice('Retention unavailable.');});
    return ()=>{active=false;};
  },[]);
  async function save(p:Policy){
    try{setPolicy(await request<Policy>('admin/retention','PUT',p));setNotice('Settings saved.');}
    catch{setNotice('Could not save. Check your limits and retry.');}
  }
  async function archive(format:'csv'|'json'){
    try{
      const items=await request<(ActivityRecord & {sequence:string})[]>('admin/archive?after='+after);
      const last=items.at(-1);
      if(!last){setAfter('0');setNotice('No further archived records. Next export starts at the beginning.');return;}
      const csv=format==='csv';
      const url=URL.createObjectURL(new Blob([csv?activityCsv(items):JSON.stringify(items)],{type:csv?'text/csv;charset=utf-8':'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='activity-'+last.sequence+'.'+format;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setAfter(last.sequence);setNotice('Export requested. Choose export again for the next page.');
    }catch{setNotice('Export failed. Please retry.');}
  }
  return <details><summary>Activity retention</summary>
    <p>Each hour, move up to 2,000 older records to a separate archive in this database. Either limit triggers archival. This does not free disk space.</p>
    {policy&&<form key={JSON.stringify(policy)} onSubmit={e=>{
      e.preventDefault();const fields=new FormData(e.currentTarget);
      void save({days:Number(fields.get('days')),count:Number(fields.get('count'))});
    }}>
      <p>{policy.disabled?'Automatic archive off':'Automatic archive on'}</p>
      <label>Days <input name="days" type="number" min="1" max="3650" required defaultValue={policy.days??90}/></label>
      <label>Recent records <input name="count" type="number" min="100" max="10000000" required defaultValue={policy.count??10000}/></label>
      <button type="submit">Save limits</button>
      <button type="button" onClick={()=>void save({disabled:true})}>Turn off</button>
    </form>}
    <button type="button" onClick={()=>void archive('json')}>Export next archived page (JSON)</button>
    <button type="button" onClick={()=>void archive('csv')}>Export next archived page (CSV)</button>
    <button type="button" onClick={()=>{setAfter('0');setNotice('Next export starts at the beginning.');}}>Restart export</button>
    <p role="status">{notice}</p>
  </details>;
}
