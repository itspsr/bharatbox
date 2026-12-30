'use client';

import {useWorkspaceText} from './workspace-language';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Skeleton } from './workspace-loading';
import { ApiError, request } from './api';

type Repeat = 'none' | 'daily' | 'weekly';
type Reminder = {
  id: string; title: string; dueAt: string; repeat: Repeat; completedAt: string | null; revision:number;
};
type ReminderInput=Pick<Reminder,'title'|'dueAt'|'repeat'>;
type Undo={kind:'create'|'edit'|'complete'|'delete';id:string;revision:number;previous?:Reminder};
type Pending={path:string;method:string;completed?:boolean;draft?:Reminder};
type Occurrence = {
  reminderId: string;
  id: string; title: string; dueAt: string; readAt: string | null;
};

function localDateTime(iso: string) {
  const date = new Date(iso);
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}

function ReminderForm({ item, onSave, onCancel, locked }: {
  item?: Reminder; onSave: (input:ReminderInput,item?:Reminder) => Promise<boolean>; onCancel?: () => void;locked:boolean;
}) {
  const tr=useWorkspaceText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    try {
      const body = {
        title: String(data.get('title')).trim(),
        dueAt: new Date(String(data.get('dueAt'))).toISOString(),
        repeat: String(data.get('repeat')) as Repeat,
      };
      if (await onSave(body,item) && !item) form.reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save reminder.');
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit} className="my-4">
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy||locked} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 sm:col-span-2">{tr("Title")}<input name="title" required maxLength={160} defaultValue={item?.title} /></label>
      <label className="grid gap-1">{tr("Due date and time")}<input name="dueAt" required type="datetime-local" defaultValue={item ? localDateTime(item.dueAt) : undefined} /></label>
      <label className="grid gap-1">{tr("Repeat")}<select aria-label={tr("Repeat")} name="repeat" className="rounded-lg border p-2" defaultValue={item?.repeat ?? 'none'}><option value="none">{tr("Once")}</option><option value="daily">{tr("Daily")}</option><option value="weekly">{tr("Weekly")}</option></select></label>
      <div className="flex gap-2"><button className="primary">{item ? 'Save changes' : 'Add reminder'}</button>{onCancel && <button type="button" onClick={onCancel}>{tr("Cancel")}</button>}</div>
    </fieldset>
  </form>;
}

function keyBytes(key: string) {
  const padded = key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

function PushSettings() {
  const [active, setActive] = useState(false);
  const [replaceDevice, setReplaceDevice] = useState(false);
  const [key, setKey] = useState('');
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    async function inspect() {
      if (!window.isSecureContext || !('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) {
        if (current) setMessage('This browser cannot receive push notifications here. Due reminders appear in your inbox.');
        return;
      }
      const config = await request<{ publicKey: string | null }>('push/config');
      if (!config.publicKey) {
        if (current) setMessage('Push notifications are unavailable on this server.');
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      const status = subscription ? await request<{enabled: boolean}>('push/subscriptions/status', 'POST', {endpoint: subscription.endpoint}) : { enabled: false };
      if (current) { setActive(status.enabled); setKey(config.publicKey); setReady(true); }
    }
    void inspect().catch(e => { if (current) setMessage(e.message); });
    return () => { current = false; };
  }, []);
  async function toggle() {
    setBusy(true); setMessage('');
    try {
      if (!active && await Notification.requestPermission() !== 'granted') {
        throw new Error('Notifications are blocked. You can change this in your browser settings.');
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active) throw new Error('The notification service is starting. Reload the page and try again.');
      let existing = await registration.pushManager.getSubscription();
      if (replaceDevice && existing) {
        if (!await existing.unsubscribe()) throw new Error('Could not remove the previous notification subscription.');
        existing = null;
        setReplaceDevice(false);
      }
      if (active) {
        if (existing) {
          await request('push/subscriptions', 'DELETE', { endpoint: existing.endpoint });
          await existing.unsubscribe();
        }
        setActive(false);
      } else {
        const sub = existing ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
        try { await request('push/subscriptions', 'POST', sub.toJSON()); }
        catch (failure) { if (!existing) await sub.unsubscribe(); throw failure; }
        setActive(true);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.message.startsWith('Reset browser notifications')) {
        setReplaceDevice(true);
        setMessage('This browser receives notifications for another BharatBox account. Replacing the subscription will stop its notifications on this browser.');
      } else {
        setMessage(e instanceof Error ? e.message : 'Could not update notifications.');
      }
    }
    finally { setBusy(false); }
  }
  return <div className="my-3">{ready && <button disabled={busy} className="underline" onClick={toggle}>{replaceDevice ? 'Replace browser subscription' : active ? 'Disable browser notifications' : 'Enable browser notifications'}</button>}{message && <p role="status">{message}</p>}</div>;
}

export function Reminders() {
  const tr=useWorkspaceText();
  const [items, setItems] = useState<Reminder[]>([]);
  const [inbox, setInbox] = useState<Occurrence[]>([]);
  const [edit, setEdit] = useState<Reminder>();
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  // Keep the pending action separate from fetched rows, even when a focus
  // or poll refresh finishes before the write does.
  const [pending,setPending]=useState<Pending>();
  const [undo,setUndo]=useState<Undo>();
  const [notice,setNotice]=useState('');
  const mutation=useRef(false);
  const shownItems=items.filter(item=>!(pending?.method==='DELETE' && pending.path==='reminders/'+item.id)).map(item=>pending?.draft?.id===item.id?pending.draft:item);
  if(pending?.draft&&pending.method==='POST'&&!shownItems.some(item=>item.id===pending.draft!.id))shownItems.push(pending.draft);
  const isComplete=(item:Reminder)=>pending?.path==='reminders/'+item.id&&pending.completed!==undefined
    ? pending.completed : Boolean(item.completedAt);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const [reminders, occurrences] = await Promise.all([request<Reminder[]>('reminders'), request<Occurrence[]>('reminders/occurrences')]);
    if (generation.current !== current) return;
    setError(''); setItems(reminders); setInbox(occurrences); setLoaded(true);
  }, []);
  useEffect(() => {
    const reload = () => { void refresh().catch(e => setError(e.message)); };
    const visible = () => { if (!document.hidden) reload(); };
    reload();
    const timer = window.setInterval(visible, 30000);
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', visible);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', reload); document.removeEventListener('visibilitychange', visible); };
  }, [refresh]);
  useEffect(() => {
    // Briefly poll across the worker dispatch window, including after a past-due edit.
    const next = items.find(item => !item.completedAt);
    if (!next) return;
    const delta = Date.parse(next.dueAt) - Date.now();
    if (delta > 30000 || (next.repeat === 'none' && inbox.some(row =>
      row.reminderId === next.id && row.dueAt === next.dueAt))) return;
    const timer = window.setTimeout(() => {
      void refresh().catch(e => setError(e.message));
    }, Math.max(0, delta) + 1500);
    return () => window.clearTimeout(timer);
  }, [items, inbox, refresh]);
  async function confirmedRefresh(){
    try{await refresh();}catch{setError('Saved. Refresh to see the latest reminders.');}
  }
  function begin(value:Pending){
    if(mutation.current)return false;
    mutation.current=true;setBusy(true);setError('');setNotice('');setPending(value);return true;
  }
  function finish(){mutation.current=false;setBusy(false);setPending(undefined);}
  function putItem(saved:Reminder){
    generation.current++;
    setItems(rows=>rows.some(row=>row.id===saved.id)?rows.map(row=>row.id===saved.id?saved:row):[...rows,saved]);
  }
  async function saveForm(input:ReminderInput,previous?:Reminder){
    const path=previous?'reminders/'+previous.id:'reminders';
    const draft:Reminder=previous?{...previous,...input}:{id:crypto.randomUUID(),...input,revision:0,completedAt:null};
    if(!begin({path,method:previous?'PATCH':'POST',draft}))return false;
    try{
      const saved=await request<Reminder>(path,previous?'PATCH':'POST',{...input,...(previous?{revision:previous.revision}:{})});
      putItem(saved);setPending(undefined);setEdit(undefined);setUndo({kind:previous?'edit':'create',id:saved.id,revision:saved.revision,previous});
      setNotice(previous?'Reminder updated.':'Reminder created.');
      await confirmedRefresh();return true;
    }catch(e){setError(e instanceof Error?e.message:'Could not save reminder.');return false;}
    finally{finish();}
  }
  async function mutate(path: string, method: string, body?: {completed:boolean}){
    const item=items.find(row=>path==='reminders/'+row.id);
    if(!begin({path,method,...body}))return;
    try{
      const saved=await request<Reminder>(method==='DELETE'&&item?path+'?revision='+item.revision:path,method,body&&item?{...body,revision:item.revision}:body);
      generation.current++;
      if(path.startsWith('reminders/occurrences/')){
        const readAt=new Date().toISOString();
        setInbox(rows=>rows.map(row=>path==='reminders/occurrences/'+row.id+'/read'?{...row,readAt}:row));
      }else if(method==='DELETE'&&item){
        setItems(rows=>rows.filter(row=>row.id!==item.id));setEdit(current=>current?.id===item.id?undefined:current);
        setUndo({kind:'delete',id:item.id,revision:item.revision+1});setNotice('Reminder deleted.');
      }else if(item){
        putItem(saved);setUndo({kind:'complete',id:item.id,revision:saved.revision,previous:item});setNotice('Reminder updated.');
      }
      await confirmedRefresh();
    }catch(e){setError(e instanceof Error?e.message:'Request failed.');}
    finally{finish();}
  }
  async function undoChange(){
    if(!undo)return;
    const path='reminders/'+undo.id;
    if(!begin({path,method:undo.kind==='create'?'DELETE':'PATCH'}))return;
    try{
      if(undo.kind==='create'){
        await request(path+'?revision='+undo.revision,'DELETE');
        generation.current++;setItems(rows=>rows.filter(row=>row.id!==undo.id));
      }else{
        const previous=undo.previous;
        const body=undo.kind==='delete'?{revision:undo.revision}:undo.kind==='complete'?{completed:!!previous?.completedAt,revision:undo.revision}:
          {title:previous?.title,dueAt:previous?.dueAt,repeat:previous?.repeat,revision:undo.revision};
        const saved=await request<Reminder>(undo.kind==='delete'?path+'/restore':path,undo.kind==='delete'?'POST':'PATCH',body);
        putItem(saved);
      }
      setUndo(undefined);setNotice('Change undone.');await confirmedRefresh();
    }catch(e){setError(e instanceof Error?e.message:'Could not undo.');}
    finally{finish();}
  }
  return <section className="panel rounded-2xl p-5 md:p-8">
    <h2 className="text-2xl font-bold">{tr("Reminders")}</h2>
    {error && <p role="alert" className="my-3">{error}</p>}
    <h3 className="mt-4 font-semibold">{edit ? 'Edit reminder' : 'New reminder'}</h3>
    <ReminderForm key={edit?.id ?? 'new'} item={edit} locked={busy} onCancel={edit ? () => setEdit(undefined) : undefined} onSave={saveForm} />
    {(notice||undo)&&<div role="status">{notice} {undo&&<><button disabled={busy} onClick={()=>void undoChange()}>{tr("Undo reminder change")}</button><button disabled={busy} onClick={()=>{setUndo(undefined);setNotice('');}}>{tr("Dismiss")}</button></>}</div>}
    {pending && <p role="status">{tr("Saving reminder…")}</p>}
    {loaded ? <ul className="grid gap-2">{shownItems.map(item => <li aria-label={item.title} key={item.id} className="panel rounded-lg p-3">
      <strong>{item.title}</strong><p><time dateTime={item.dueAt}>{new Date(item.dueAt).toLocaleString()}</time> · {item.repeat === 'none' ? 'Once' : item.repeat}{isComplete(item) ? ' · Completed' : ''}</p>
      <div className="flex flex-wrap"><button disabled={busy} onClick={() => setEdit(item)}>{tr("Edit")}</button><button disabled={busy} onClick={() => void mutate('reminders/' + item.id, 'PATCH', { completed: !item.completedAt })}>{isComplete(item) ? 'Reopen' : 'Complete'}</button><button disabled={busy} onClick={() => { if (window.confirm('Delete this reminder? You can undo the change for up to 24 hours.')) void mutate('reminders/' + item.id, 'DELETE'); }}>{tr("Delete")}</button></div>
    </li>)}</ul> : <Skeleton label="Loading reminders"/>}
    {loaded && !shownItems.length && <p>{tr("No reminders yet.")}</p>}
    <h3 className="mt-6 font-semibold">{tr("Inbox")}</h3>
    <PushSettings />
    <ul>{inbox.map(entry => <li key={entry.id} className="mb-2">
      <strong>{entry.title}</strong> · <time dateTime={entry.dueAt}>{new Date(entry.dueAt).toLocaleString()}</time>
      {!entry.readAt && pending?.path!=='reminders/occurrences/'+entry.id+'/read' && <button disabled={busy} onClick={() => void mutate('reminders/occurrences/' + entry.id + '/read', 'PATCH')}>{tr("Mark as read")}</button>}
    </li>)}</ul>
    {loaded && !inbox.length && <p>{tr("No due reminders in your inbox.")}</p>}
  </section>;
}
