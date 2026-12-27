'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Skeleton } from './workspace-loading';
import { ApiError, request } from './api';

type Repeat = 'none' | 'daily' | 'weekly';
type Reminder = {
  id: string; title: string; dueAt: string; repeat: Repeat; completedAt: string | null;
};
type Occurrence = {
  reminderId: string;
  id: string; title: string; dueAt: string; readAt: string | null;
};

function localDateTime(iso: string) {
  const date = new Date(iso);
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}

function ReminderForm({ item, onSaved, onCancel }: {
  item?: Reminder; onSaved: () => Promise<void>; onCancel?: () => void;
}) {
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
        repeat: data.get('repeat'),
      };
      await request(item ? 'reminders/' + item.id : 'reminders', item ? 'PATCH' : 'POST', body);
      if (!item) form.reset();
      await onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save reminder.');
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit} className="my-4">
    {error && <p role="alert">{error}</p>}
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1 sm:col-span-2">Title<input name="title" required maxLength={160} defaultValue={item?.title} /></label>
      <label className="grid gap-1">Due date and time<input name="dueAt" required type="datetime-local" defaultValue={item ? localDateTime(item.dueAt) : undefined} /></label>
      <label className="grid gap-1">Repeat<select aria-label="Repeat" name="repeat" className="rounded-lg border p-2" defaultValue={item?.repeat ?? 'none'}><option value="none">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
      <div className="flex gap-2"><button className="primary">{item ? 'Save changes' : 'Add reminder'}</button>{onCancel && <button type="button" onClick={onCancel}>Cancel</button>}</div>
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
  const [items, setItems] = useState<Reminder[]>([]);
  const [inbox, setInbox] = useState<Occurrence[]>([]);
  const [edit, setEdit] = useState<Reminder>();
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  // Keep the pending action separate from fetched rows, even when a focus
  // or poll refresh finishes before the write does.
  const [pending,setPending]=useState<{path:string;method:string;completed?:boolean}>();
  const shownItems=items.filter(item=>!(pending?.method==='DELETE' && pending.path==='reminders/'+item.id));
  const isComplete=(item:Reminder)=>pending?.path==='reminders/'+item.id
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
  async function mutate(path: string, method: string, body?: {completed:boolean}) {
    setBusy(true); setError('');
    setPending({path,method,...body});
    try {
      const saved=await request<Reminder>(path,method,body);
      // Ignore older polls and retain a successful write on refresh failure.
      generation.current++;
      if(path.startsWith('reminders/occurrences/')){
        const readAt=new Date().toISOString();
        setInbox(rows=>rows.map(row=>path==='reminders/occurrences/'+row.id+'/read'?{...row,readAt}:row));
      }else if(method==='DELETE'){
        setItems(rows=>rows.filter(row=>path!=='reminders/'+row.id));
        setEdit(current=>current && path==='reminders/'+current.id?undefined:current);
      }else{
        setItems(rows=>rows.map(row=>row.id===saved.id?saved:row));
      }
      try{await refresh();}catch{setError('Saved. Refresh to see the latest reminders.');}
    }
    catch (e) { setError(e instanceof Error ? e.message : 'Request failed.'); }
    finally { setBusy(false);setPending(undefined); }
  }
  return <section className="panel rounded-2xl p-5 md:p-8">
    <h2 className="text-2xl font-bold">Reminders</h2>
    {error && <p role="alert" className="my-3">{error}</p>}
    <h3 className="mt-4 font-semibold">{edit ? 'Edit reminder' : 'New reminder'}</h3>
    <ReminderForm key={edit?.id ?? 'new'} item={edit} onCancel={edit ? () => setEdit(undefined) : undefined} onSaved={async () => { setEdit(undefined); await refresh(); }} />
    {pending && <p role="status">Saving reminder…</p>}
    {loaded ? <ul className="grid gap-2">{shownItems.map(item => <li aria-label={item.title} key={item.id} className="panel rounded-lg p-3">
      <strong>{item.title}</strong><p><time dateTime={item.dueAt}>{new Date(item.dueAt).toLocaleString()}</time> · {item.repeat === 'none' ? 'Once' : item.repeat}{isComplete(item) ? ' · Completed' : ''}</p>
      <div className="flex flex-wrap"><button disabled={busy} onClick={() => setEdit(item)}>Edit</button><button disabled={busy} onClick={() => void mutate('reminders/' + item.id, 'PATCH', { completed: !item.completedAt })}>{isComplete(item) ? 'Reopen' : 'Complete'}</button><button disabled={busy} onClick={() => { if (window.confirm('Delete this reminder?')) void mutate('reminders/' + item.id, 'DELETE'); }}>Delete</button></div>
    </li>)}</ul> : <Skeleton label="Loading reminders"/>}
    {loaded && !shownItems.length && <p>No reminders yet.</p>}
    <h3 className="mt-6 font-semibold">Inbox</h3>
    <PushSettings />
    <ul>{inbox.map(entry => <li key={entry.id} className="mb-2">
      <strong>{entry.title}</strong> · <time dateTime={entry.dueAt}>{new Date(entry.dueAt).toLocaleString()}</time>
      {!entry.readAt && pending?.path!=='reminders/occurrences/'+entry.id+'/read' && <button disabled={busy} onClick={() => void mutate('reminders/occurrences/' + entry.id + '/read', 'PATCH')}>Mark as read</button>}
    </li>)}</ul>
    {loaded && !inbox.length && <p>No due reminders in your inbox.</p>}
  </section>;
}
