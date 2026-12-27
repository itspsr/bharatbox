'use client';
import {Mode,ItemMenu,Info} from './desk';
import {Study} from './study';
import {useTransfers,TransferPanel} from './transfer-panel';
import {DriveDialog} from './drive-dialog';
import { Vault } from './vault';
import { Photos } from './photos';

import { useEffect, useState, useRef, type FormEvent } from 'react';

import { ApiError, request, type Account } from './api';
import { Sheets } from './sheets';
import { Notes } from './notes';
import { Reminders } from './reminders';
import { SecuritySettings } from './security-settings';
import { transmit, type PendingUpload } from './upload';

import { ChangeItemDialog, VersionsDialog, type Operation } from './drive-item-actions';
import { driveFilePath, driveItemPath, loadItems, searchItems, type Folder, type Item } from './drive-model';
import { PreviewDialog, Thumbnail, isPicture } from './file-preview';
import { ShareDialog } from './share-dialog';
import { CommandPalette, type Command } from './command-palette';
import { copy, language, languages, type Language } from './polish-copy';
import {WorkspaceLanguage} from './workspace-language';
import {workspaceText} from './workspace-copy';
import { Skeleton, WorkspaceBoundary } from './workspace-loading';

type DriveUndo={path:string;method:'POST'|'PATCH';body:Record<string,unknown>};

type WorkspaceView = 'drive' | 'notes' | 'reminders' | 'photos' | 'vault' | 'sheets' | 'study';

function landingView(): WorkspaceView {
  const view = new URLSearchParams(window.location.search).get('view');
  return view === 'reminders' || view === 'photos' ? view : 'drive';
}

const itemActions: { id: Operation; label: string; filesOnly?: boolean }[] = [
  { id: 'rename', label: 'Rename' },
  { id: 'move', label: 'Move' },
  { id: 'trash', label: 'Move to trash' },
  { id: 'preview', label: 'Preview', filesOnly: true },
  { id: 'versions', label: 'Version history', filesOnly: true },
  { id: 'share', label: 'Share', filesOnly: true },
];

export default function Home() {
  const [lang,setLang]=useState<Language>('en');
  const tr=(label:string)=>workspaceText(lang,label);
  const [palette,setPalette]=useState<'search'|'help'>();
  const [noteCommand,setNoteCommand]=useState<{id:string;serial:number}>();
  const [sheetCommand,setSheetCommand]=useState<{id:string;serial:number}>();
  function chooseLanguage(next:Language){
    try{localStorage.setItem('bharatbox-language',next);}catch{/* session-only preference */}
    setLang(next);
  }
  function changeLanguage(){chooseLanguage(languages[(languages.indexOf(lang)+1)%languages.length]);}
  function translate(english: string, translation: string) {
    return workspaceText(lang,english,translation);
  }
  useEffect(() => {
    const apply = () => {
      let value:Language='en';
      try{value=language(localStorage.getItem('bharatbox-language'));}catch{/* storage unavailable */}
      setLang(value);
    };
    apply();
    window.addEventListener('storage', apply);
    return () => window.removeEventListener('storage', apply);
  }, []);
  useEffect(()=>{document.documentElement.lang=lang==='hinglish'?'hi-Latn':lang;},[lang]);
  const [account, setAccount] = useState<Account>();
  const [path, setPath] = useState<Folder[]>([]);
  const [compact, setCompact] = useState(false);
  const [order, setOrder] = useState('default');
  const [items, setItems] = useState<Item[]>([]);
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [progress, setProgress] = useState<number>();
  const [mode, setMode] = useState('login');
  const [needsCode, setNeedsCode] = useState(false);
  const [security, setSecurity] = useState(false);
  const [view, setView] = useState<WorkspaceView>('drive');
  const [photoScroll,setPhotoScroll]=useState<{accountId:string;offset:number}>();
  const [notesOpened, setNotesOpened] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<{ item: Item; operation: Operation }>();
  const [loadedRevision, setLoadedRevision] = useState(-1);
  const [shared,setShared]=useState(false);
  const [slim,setSlim]=useState(false);
  const [drawer,setDrawer]=useState(false);
  const [menu,setMenu]=useState<{item:Item;x:number;y:number}>();
  const [info,setInfo]=useState<Item>();
  const [confirm,setConfirm]=useState(false);
  const [checked,check]=useState<string[]>([]);
  const [notice,notify]=useState('');
  const [driveUndo,setDriveUndo]=useState<DriveUndo[]>([]);
  const hold=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const transfers=useTransfers(refresh);
  const parent = path.at(-1)?.id;

  function refresh() {
    check([]);
    setRevision(current => current + 1);
  }

  useEffect(() => {
    request<Account>('account').then(user => {
      setView(landingView());
      setAccount(user);
    }).catch(error => {
      if (error instanceof ApiError && error.status === 401) {
        if (location.hash === '#family') setMode('signup');
      } else setError(error.message);
    });
  }, []);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId || !revision) return;
    let active = true;
    request<Account>('account').then(latest => {
      if (active) setAccount(current => current?.id === latest.id && current &&
        (current.used_bytes !== latest.used_bytes || current.quota_bytes !== latest.quota_bytes)
        ? { ...current, used_bytes: latest.used_bytes, quota_bytes: latest.quota_bytes } : current);
    }).catch(() => { /* Preserve the last reported usage while offline. */ });
    return () => { active = false; };
  }, [accountId, revision]);

  function loadUploads() {
    return request<PendingUpload[]>('drive/uploads');
  }

  useEffect(() => {
    if (!account || view !== 'drive') return;
    let active = true;
    loadUploads().then(result => { if (active) setUploads(result); })
      .catch(error => { if (active) setError(error.message); });
    const results = shared ? request<Item[]>('drive/shared') : trash ? request<Item[]>('drive/trash') : query ? searchItems(query) : loadItems(parent);
    results.then(result => {
      if (!active) return;
      setItems(Array.isArray(result) ? result : result.items);
      setCursor(Array.isArray(result) ? null : result.nextCursor);
      setLoadedRevision(revision);
    }).catch(error => {
      if (!active) return;
      setError(error.message);
      setLoadedRevision(revision);
    });
    return () => { active = false; };
  }, [account, parent, query, trash, revision, view, shared]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await work(); } catch (error) {
      setError(error instanceof Error ? error.message : 'Request failed');
    } finally { setBusy(false); }
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void action(async () => {
      const code = values.get('code');
      try {
        await request('auth/' + mode, 'POST', { email: values.get('email'), password: values.get('password'), ...(code ? { code } : {}) });
      } catch (failure) {
        if (mode === 'login' && failure instanceof ApiError && failure.code === 'SECOND_FACTOR_REQUIRED') {
          setNeedsCode(true);
          return;
        }
        throw failure;
      }
      setAccount(await request<Account>('account'));
      setView(landingView());
      setNeedsCode(false);
    });
  }

  function createFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('name');
    void action(async () => {
      const temporary='pending-'+Date.now();
      const optimistic:Item={id:temporary,name:String(name).trim(),kind:'folder',bytes:'0',parent_id:parent??null};
      setItems(current=>[optimistic,...current]);
      try {
        const created=await request<Item>('drive/folders','POST',{name,parent});
        setItems(current=>current.map(item=>item.id===temporary?created:item));
        form.reset();refresh();
      }catch(failure){
        setItems(current=>current.filter(item=>item.id!==temporary));
        throw failure;
      }
    });
  }

  function uploadFile(file: File, existing?: PendingUpload, versionTarget?: Item) {
    void action(async () => {
      let upload = existing;
      setProgress(0);
      try {
        if (!upload) {
          const created = await request<{ id: string; partBytes: number }>('drive/uploads', 'POST', { name: file.name, bytes: file.size, ...(versionTarget ? { fileId: versionTarget.id } : { parent }) });
          upload = { ...created, name: file.name.normalize('NFC').trim(), bytes: String(file.size), parent_id: versionTarget?.parent_id ?? parent ?? null, parts: [] };
        }
        await transmit(file, upload, setProgress);
        await request('drive/uploads/' + upload.id + '/complete', 'POST');
        refresh();
      } finally {
        setProgress(undefined);
        const refreshed = await loadUploads().catch(() => null);
        if (refreshed) setUploads(refreshed);
      }
    });
  }

  function navigate(next: Folder[]) {
    setError('');
    setItems([]);
    setCursor(null);
    setPath(next);
    setShared(false);
    setTrash(false);
    setQuery('');
    refresh();
  }

  function findItems(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('query');
    if (typeof value !== 'string' || !value.trim()) return;
    setError('');
    setItems([]);
    setCursor(null);
    setShared(false);
    setTrash(false);
    activateView('drive');
    setQuery(value.trim());
    refresh();
  }

  function showTrash() {
    setError('');
    setItems([]);
    setCursor(null);
    setShared(false);
    setTrash(true);
    setQuery('');
    refresh();
  }

  // Apply a display-only edit immediately; reconcile on success and restore the
  // individual item on failure without discarding unrelated list updates.
  function optimisticItem(item:Item,operation:'rename'|'trash'|'move'|'restore',name?:string){
    const position=items.findIndex(row=>row.id===item.id);
    if(position<0)return ()=>{};
    const original=items[position];
    setItems(current=>operation!=='rename'?current.filter(row=>row.id!==item.id):current.map(row=>row.id===item.id?{...row,name:name??row.name}:row));
    return ()=>{
      setItems(current=>{
        if(operation==='rename')return current.map(row=>row.id===item.id&&row.name===name?{...row,name:original.name}:row);
        if(current.some(row=>row.id===item.id))return current;
        const next=[...current];next.splice(Math.min(position,next.length),0,original);return next;
      });
    };
  }

  function finishItemChange(result?:Item) {
    const previous=selection?.item,operation=selection?.operation;
    if(previous&&previous.revision!==undefined){
      const revision=result?.revision??previous.revision+1;
      const endpoint=driveItemPath(previous);
      if(operation==='rename')setDriveUndo([{path:endpoint,method:'PATCH',body:{name:previous.name,revision}}]);
      if(operation==='move')setDriveUndo([{path:endpoint,method:'PATCH',body:{parent:previous.parent_id,revision}}]);
      if(operation==='trash')setDriveUndo([{path:endpoint+'/restore',method:'POST',body:{revision}}]);
      if(operation==='restore')setDriveUndo([{path:endpoint+'/trash',method:'POST',body:{revision}}]);
    }
    setSelection(undefined);
    setError('');
    refresh();
  }

  function undoDriveChange(){
    void action(async()=>{
      const failed:DriveUndo[]=[];
      for(const undo of driveUndo){try{await request(undo.path,undo.method,undo.body);}catch{failed.push(undo);}}
      setDriveUndo(failed);
      refresh();
      if(failed.length)throw new Error('Some changes could not be undone. Refresh to check current server state.');
      notify('Drive change undone.');
    });
  }

  function activateView(destination: WorkspaceView) {
    if(view==='photos'&&destination!=='photos'&&account&&!security){
      const timeline=document.querySelector('[data-photo-timeline="true"]');
      setPhotoScroll(timeline?{accountId:account.id,offset:Math.max(0,-timeline.getBoundingClientRect().top)}:undefined);
    }
    setError('');
    setSecurity(false);
    setDrawer(false);
    setView(destination);
    if (destination === 'notes' || destination === 'study') setNotesOpened(true);
  }

  function returnToSignIn() {
    transfers.clear();setUploads([]);setMenu(undefined);setInfo(undefined);setConfirm(false);notify('');setDriveUndo([]);
    setPalette(undefined);setNoteCommand(undefined);setSheetCommand(undefined);
    setAccount(undefined);setPhotoScroll(undefined);
    setSecurity(false);
    setView('drive');
    setNotesOpened(false);
    setMode('login');
    setNeedsCode(false);
    setSelection(undefined);
    navigate([]);
  }

  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>notify(''),3000);
    return ()=>clearTimeout(timer);
  },[notice]);
  useEffect(()=>{
    function shortcuts(event:KeyboardEvent){
      if(!account||busy||document.querySelector('dialog[open]'))return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setPalette('search');return;}
      if(event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable=true]'))return;
      if(event.key==='?'){event.preventDefault();setPalette('help');return;}
      if(event.key==='Escape'){setDrawer(false);check([])}
      if(view!=='drive'||security)return;
      if(event.key==='/'){event.preventDefault();document.querySelector<HTMLInputElement>('.bb-search input')?.focus()}
      if(trash)return;
      if((event.ctrlKey||event.metaKey)&&event.key==='a'){event.preventDefault();check(items.map(i=>i.id))}
      if(event.key==='Delete'&&checked.length)setConfirm(true);
      const item=items.find(i=>i.id===checked[0]);
      if(event.key==='F2'&&checked.length===1&&item)setSelection({item,operation:'rename'});
    }
    const message=(event:MessageEvent)=>{
      if(account&&!busy&&event.origin===location.origin&&event.data?.type==='bb-command-palette'&&event.source===document.querySelector<HTMLIFrameElement>('iframe[title="Sheets"]')?.contentWindow&&!document.querySelector('dialog[open]'))setPalette('search');
    };
    window.addEventListener('keydown',shortcuts);window.addEventListener('message',message);
    return ()=>{window.removeEventListener('keydown',shortcuts);window.removeEventListener('message',message);};
  },[account,busy,security,view,trash,items,checked]);

  function chooseCommand(id:Command['id']){
    if(id==='upload')document.getElementById('quick-file')?.click();
    if(id==='settings')setSecurity(true);
    if(id==='theme')document.querySelector<HTMLButtonElement>('button[aria-label="Dark mode"]')?.click();
    if(id==='language')changeLanguage();
    if(id==='folder'){activateView('drive');navigate([]);requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('input[name=name]')?.focus());}
    if(id==='note'){activateView('notes');setNoteCommand(previous=>({id:'new',serial:(previous?.serial??0)+1}));}
    if(id==='sheet' && (view!=='sheets'||security||window.confirm('Open a new workbook? Save any unsaved workbook first.'))){activateView('sheets');setSheetCommand(previous=>({id:'',serial:(previous?.serial??0)+1}));}
  }
  function openCommand(match:Parameters<React.ComponentProps<typeof CommandPalette>['open']>[0]){
    if(match.kind==='file'){activateView('drive');navigate(match.item.kind==='folder'?[match.item]:[]);if(match.item.kind==='file')setSelection({item:match.item,operation:'preview'});}
    if(match.kind==='note'){activateView('notes');setNoteCommand(previous=>({id:match.id,serial:(previous?.serial??0)+1}));}
    if(match.kind==='sheet'&&(view!=='sheets'||security||window.confirm('Open another workbook? Save your changes first.'))){activateView('sheets');setSheetCommand(previous=>({id:match.id,serial:(previous?.serial??0)+1}));}
  }

  function perform(item:Item,key:string){
    setMenu(undefined);
    if(key==='details'){setInfo(item);return}
    if(key==='open'&&item.kind==='folder'){navigate(query?[item]:[...path,item]);return}
    if(key==='star'){
      void action(async()=>{
        const starred=!item.starred;
        setItems(current=>current.map(row=>row.id===item.id?{...row,starred}:row));
        try{
          const saved=await request<Item>(driveItemPath(item),'PATCH',{starred,revision:item.revision});
          setItems(current=>current.map(row=>row.id===item.id?saved:row));
          setDriveUndo([{path:driveItemPath(item),method:'PATCH',body:{starred:!!item.starred,revision:saved.revision}}]);
          notify(starred?'Star added.':'Star removed.');
        }catch(error){
          setItems(current=>current.map(row=>row.id===item.id?item:row));
          throw error;
        }
      });
      return;
    }
    if(key==='copy'){
      void action(async()=>{
        const temporary='pending-'+crypto.randomUUID();
        const name='Copy of '+item.name;
        const show=!query&&!shared&&!trash&&(parent??null)===item.parent_id;
        if(show)setItems(current=>[{...item,id:temporary,name,starred:false},...current]);
        try{
          const copied=await request<Item>(driveItemPath(item)+'/copy','POST',{name,revision:item.revision});
          setItems(current=>current.map(row=>row.id===temporary?copied:row));
          setDriveUndo([{path:driveItemPath(copied)+'/trash',method:'POST',body:{revision:copied.revision}}]);
          notify('File copied.');
          refresh();
        }catch(error){
          setItems(current=>current.filter(row=>row.id!==temporary));
          throw error;
        }
      });
      return;
    }
    setSelection({item,operation:key==='open'?'preview':key as Operation});
  }
  async function changeMany(ids:string[],destination?:string){
    const before=items.filter(item=>ids.includes(item.id));
    setItems(current=>current.filter(item=>!ids.includes(item.id)));
    const inverse:DriveUndo[]=[];
    try{
      for(const item of before){
        const path=driveItemPath(item);
        try{
          if(destination){
            const saved=await request<Item>(path,'PATCH',{parent:destination,revision:item.revision});
            inverse.push({path,method:'PATCH',body:{parent:item.parent_id,revision:saved.revision}});
          }else{
            await request(path+'/trash','POST',{revision:item.revision});
            inverse.push({path:path+'/restore',method:'POST',body:{revision:item.revision===undefined?undefined:item.revision+1}});
          }
        }catch{
          setItems(current=>current.some(row=>row.id===item.id)?current:[...current,item]);
        }
      }
    }finally{
      setDriveUndo(inverse);
      refresh();setConfirm(false);
      notify(inverse.length+' of '+ids.length+(destination?' moved':' moved to trash')+(inverse.length<ids.length?'; unconfirmed changes restored.':''));
    }
  }
  const visibleItems = order === 'default' ? items : [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    if (order === 'size' && a.kind === 'file') return Number(b.bytes) - Number(a.bytes);
    return a.name.localeCompare(b.name, lang === 'hi' ? 'hi' : 'en', { numeric: true }) * (order === 'reverse' ? -1 : 1);
  });
  const files=visibleItems.filter(item=>item.kind==='file');
  return (
    <WorkspaceLanguage.Provider value={lang}><main data-slim={slim} data-drawer={drawer} className="bb-shell mx-auto max-w-6xl px-4 py-5 md:px-8">
      <header className="bb-head mb-6 flex flex-wrap items-center justify-between gap-2">
        {account && <button className="rail-toggle" aria-label={tr("Toggle sidebar")} aria-controls="workspace-nav" onClick={()=>matchMedia('(max-width:900px)').matches?setDrawer(!drawer):setSlim(!slim)}>☰</button>}
        <h1 className="bb-brand text-2xl font-bold tracking-tight">BharatBox</h1>
        {account && <>
          <form className="bb-search" onSubmit={findItems}>
            <input name="query" aria-label={translate('Search Drive', 'ड्राइव में खोजें')} placeholder={translate('Search Drive', 'ड्राइव में खोजें')} maxLength={200} required />
            <button className="primary" disabled={busy}>{translate('Search', 'खोजें')}</button>
          </form>
          <button className="primary quick-upload" disabled={busy} onClick={()=>document.getElementById('quick-file')?.click()}>↑ {translate('Upload','अपलोड')}</button>
          <input hidden id="quick-file" type="file" multiple onChange={event=>{
            transfers.enqueue(Array.from(event.target.files??[]),view==='drive'&&!trash&&!query&&!shared?parent??null:null);
            event.target.value='';
          }}/>
        </>}
        {account&&<button aria-label={copy[lang].palette} onClick={()=>setPalette('search')}>⌘ K</button>}
        <Mode/>
        <div className="flex flex-wrap gap-1" role="group" aria-label={copy[lang].language}>
          {languages.filter(value=>value!==lang).map(value=><button key={value} className="underline" onClick={()=>chooseLanguage(value)}>{value==='hi'?'हिन्दी':value==='hinglish'?'Hinglish':'English'}</button>)}
        </div>
        {account && <div className="account-bar">
          <details className="avatar"><summary aria-label={tr("Profile")}>{account.email[0].toUpperCase()}</summary>
          <div className="panel"><strong>{account.email}</strong><p>{account.is_admin?'Administrator':'Personal account'}</p>
          <button onClick={e=>{e.currentTarget.closest('details')!.open=false;setSecurity(true)}}>Profile &amp; sessions</button></div></details>
          <button disabled={busy} onClick={() => { setSecurity(!security); setError(''); }}>
            {security ? translate('Back to workspace', 'वापस जाएँ') : translate('Security settings', 'सुरक्षा सेटिंग्स')}
          </button>
          <button disabled={busy} onClick={() => void action(async () => {
            await request('auth/session', 'DELETE');
            returnToSignIn();
          })}>{translate('Sign out', 'साइन आउट')}</button>
        </div>}
      </header>
      {account&&palette&&<CommandPalette key={palette} lang={lang} helpOnly={palette==='help'} close={()=>setPalette(undefined)} choose={chooseCommand} open={openCommand}/>}
      {account && <TransferPanel jobs={transfers.jobs} update={transfers.update}/>}
      {(notice||driveUndo.length>0)&&<div className="bb-toast" role="status"><span>{notice||"Last Drive change confirmed."}</span>{driveUndo.length>0&&<><button disabled={busy} onClick={undoDriveChange}>{tr("Undo Drive change")}</button><button onClick={()=>setDriveUndo([])}>{tr("Dismiss")}</button></>}</div>}
      {drawer&&<button aria-label={tr("Close sidebar")} className="shade" onClick={()=>setDrawer(false)}/>}
      {account && <nav id="workspace-nav" aria-label={translate('Workspace', 'कार्यस्थान')} className="bb-tabs mb-5 flex flex-wrap gap-2">
        <button type="button" aria-current={!security && view === 'drive' && !trash && !shared ? 'page' : undefined} disabled={busy} onClick={() => {activateView('drive');if(trash||shared)navigate([])}}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h7l2 3h9v11H3Z" /></svg>{translate('Files', 'फ़ाइलें')}</button>
        <button type="button" aria-current={!security && view === 'notes' ? 'page' : undefined} disabled={busy} onClick={() => activateView('notes')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h14v13l-5 5H5ZM9 8h6M9 12h5M14 21v-5h5" /></svg>{translate('Notes', 'नोट्स')}</button>
        <button type="button" aria-current={!security && view === 'reminders' ? 'page' : undefined} disabled={busy} onClick={() => activateView('reminders')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20h4" /></svg>{translate('Reminders', 'रिमाइंडर')}</button>
        <button type="button" aria-current={!security && view === 'sheets' ? 'page' : undefined} disabled={busy} onClick={() => activateView('sheets')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3ZM3 10h18M3 15h18M10 4v16" /></svg>{translate('Sheets', 'शीट्स')}</button>
        <button type="button" aria-current={!security && view === 'vault' ? 'page' : undefined} disabled={busy} onClick={() => activateView('vault')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></svg>{translate('Vault', 'तिजोरी')}</button>
        <button type="button" aria-current={!security && view === 'photos' ? 'page' : undefined} disabled={busy} onClick={() => activateView('photos')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 8h1" /></svg>{translate('Photos', 'फ़ोटो')}</button>
        <button aria-current={view==='drive'&&shared&&!security?'page':undefined} disabled={busy} onClick={()=>{activateView('drive');navigate([]);setShared(true)}}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 15l6-6m-3-3 2-2a5 5 0 0 1 7 7l-3 3M6 10l-3 3a5 5 0 0 0 7 7l2-2"/></svg>{translate('Shared','साझा')}</button>
        <button aria-current={view==='drive'&&trash&&!security?'page':undefined} disabled={busy} onClick={()=>{activateView('drive');showTrash()}}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>{translate('Trash','कूड़ेदान')}</button>
        <button type="button" aria-current={!security && view==='study'?'page':undefined} disabled={busy} onClick={()=>activateView('study')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>{tr("Study Hub")}</button>
        <div className="bb-meter">
          <strong>{translate('Storage', 'स्टोरेज')}</strong>
          <progress max={Math.max(1, Number(account.quota_bytes))} value={Number(account.used_bytes)} aria-label={translate('Storage used', 'इस्तेमाल किया गया स्टोरेज')} />
          <small>{(Number(account.used_bytes)/1048576).toFixed(1)} / {(Number(account.quota_bytes)/1048576).toFixed(1)} MiB</small>
        </div>
      </nav>}
      {error && <p role="alert" className="mb-4 font-medium">{error}</p>}
      {account && !security && view === 'sheets' && <WorkspaceBoundary key="sheets" lang={lang}><Sheets command={sheetCommand}/></WorkspaceBoundary>}
      {account && !security && view === 'vault' && <Vault key={account.id} onChange={refresh} />}
      {account && !security && view === 'photos' && <WorkspaceBoundary key="photos" lang={lang}><Photos key={account.id} restoreOffset={photoScroll?.accountId===account.id?photoScroll.offset:0}/></WorkspaceBoundary>}
      {account && !security && view==='study' && <Study key={account.id}/>}
      {account && notesOpened && <div hidden={security || (view !== 'notes' && view !== 'study')}><WorkspaceBoundary key="notes" lang={lang}><Notes key={account.id} accountId={account.id} command={noteCommand}/></WorkspaceBoundary></div>}
      {account && security ? <SecuritySettings account={account} onAccountChange={updated => setAccount(current => current?.email === updated.email ? updated : current)} onSignOut={returnToSignIn} /> : account && (view === 'reminders'||view==='study') ? <WorkspaceBoundary key="reminders" lang={lang}><Reminders key={account.id}/></WorkspaceBoundary> : account && view === 'drive' ? (
        <section className="bb-drive panel rounded-2xl p-5 md:p-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-semibold">{shared?translate('Shared files','साझा फ़ाइलें'):translate('My files', 'मेरी फ़ाइलें')}</h2><p className="break-all text-sm opacity-75">{account.email}</p></div>

          </div>
          <nav aria-label={tr("Current folder")} className="mb-4 flex flex-wrap">
            <button disabled={busy} onClick={() => navigate([])}>{translate('Drive', 'ड्राइव')}</button>
            {!trash && !query && !shared && path.map((folder, index) => <button disabled={busy} key={folder.id} onClick={() => navigate(path.slice(0, index + 1))}>/ {folder.name}</button>)}
          </nav>
          {trash && <h2 className="mb-4 text-xl font-semibold">{translate('Trash', 'कूड़ेदान')}</h2>}
          {query && <h2 className="mb-4 break-all text-xl font-semibold">Results for “{query}”</h2>}
          {!trash && !query && !shared && <>
          <form className="mb-6 flex flex-wrap gap-3" onSubmit={createFolder}>
            <input name="name" aria-label={translate('Folder name', 'फ़ोल्डर का नाम')} placeholder={translate('Folder name', 'फ़ोल्डर का नाम')} required maxLength={255} />
            <button disabled={busy} className="primary">{translate('Create folder', 'फ़ोल्डर बनाएँ')}</button>
          </form>
          <div className="bb-drop mb-5 rounded-lg border border-dashed p-4" onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault();
            if(!busy)transfers.enqueue(Array.from(event.dataTransfer.files),parent??null);
          }}>
            <label className="grid gap-2">{translate('Upload a file or drop it here', 'फ़ाइल अपलोड करें या यहाँ छोड़ें')}
              <input aria-label={translate('Upload a file', 'फ़ाइल अपलोड करें')} type="file" multiple disabled={busy} onChange={event => {
                transfers.enqueue(Array.from(event.target.files??[]),parent??null);
                event.target.value = '';
              }} />
            </label>
            {progress !== undefined && <progress aria-label={tr("Upload progress")} value={progress} max={100} className="mt-3 w-full" />}
          </div>
          {uploads.filter(upload => !transfers.jobs.some(job=>job.session?.id===upload.id) && upload.parent_id === (parent ?? null)).map(upload => (
            <div key={upload.id} className="panel mb-3 rounded-lg p-3">
              <label className="grid gap-2">{tr("Resume")} {upload.name}
                <input type="file" disabled={busy} onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) uploadFile(file, upload);
                }} />
              </label>
              <button disabled={busy} onClick={() => void action(async () => {
                await request('drive/uploads/' + upload.id, 'DELETE');
                setUploads(await loadUploads());
              })}>{translate('Cancel upload', 'अपलोड रद्द करें')}</button>
            </div>
          ))}
          </>}
          {loadedRevision !== revision && !items.length ? <Skeleton label={copy[lang].loading}/> : items.length ? (
            <>
            <div className="bb-tools">
              {!trash&&<input aria-label={tr("Select all loaded items")} type="checkbox" checked={checked.length===items.length} onChange={e=>check(e.target.checked?items.map(i=>i.id):[])}/>}
              {!!checked.length&&!trash&&<button disabled={busy} onClick={()=>setConfirm(true)}>Trash selected ({checked.length})</button>}
              <strong>{items.length}{cursor ? '+' : ''} {translate('items', 'आइटम')}</strong>
              <select aria-label={translate('Sort loaded items', 'आइटम क्रम')} value={order} onChange={e => setOrder(e.target.value)}>
                <option value="default">{translate('Default order','मूल क्रम')}</option>
                <option value="name">{translate('Name A–Z','नाम A–Z')}</option>
                <option value="reverse">{translate('Name Z–A','नाम Z–A')}</option>
                <option value="size">{translate('Largest first','बड़ी फ़ाइलें पहले')}</option>
              </select>
              <button type="button" aria-pressed={!compact} onClick={()=>setCompact(false)}>{translate('Grid','ग्रिड')}</button>
              <button type="button" aria-pressed={compact} onClick={()=>setCompact(true)}>{translate('List','सूची')}</button>
            </div>
            <ul className={compact ? 'bb-list' : 'bb-grid'}>
              {visibleItems.map(item => (
                <li draggable={!trash&&!busy} onDragStart={e=>e.dataTransfer.setData('application/x-bharatbox',item.id)}
                  onDragOver={e=>{if(item.kind==='folder'&&!trash)e.preventDefault()}}
                  onDrop={e=>{
                    e.preventDefault();
                    if(trash||busy||item.kind!=='folder')return;
                    if(e.dataTransfer.files.length){transfers.enqueue(Array.from(e.dataTransfer.files),item.id);return}
                    const id=e.dataTransfer.getData('application/x-bharatbox');
                    if(!items.some(i=>i.id===id))return;
                    const ids=checked.includes(id)?checked:[id];
                    if(!ids.includes(item.id))void action(()=>changeMany(ids,item.id));
                  }}
                  onContextMenu={e=>{if(!trash&&!busy){e.preventDefault();setMenu({item,x:e.clientX,y:e.clientY})}}}
                  onPointerDown={e=>{if(e.pointerType==='touch'&&!trash&&!busy){
                    const {clientX:x,clientY:y}=e;
                    hold.current=setTimeout(()=>setMenu({item,x,y}),550);
                  }}}
                  onPointerUp={()=>clearTimeout(hold.current)} onPointerCancel={()=>clearTimeout(hold.current)} onPointerMove={()=>clearTimeout(hold.current)}
                  aria-label={item.name} data-kind={item.kind} className="bb-item panel grid content-start gap-1 rounded-lg p-2" key={item.id}>
                  {item.id.startsWith('pending-') ? <span aria-busy="true">{item.name} · {copy[lang].loading}</span> : trash ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-1">
                      <span className="break-all">{item.name}</span>
                      <button disabled={busy} onClick={() => setSelection({ item, operation: 'restore' })}>{tr("Restore")}</button>
                    </div>
                  ) : (
                    <>
                      <input className="bb-check" aria-label={'Select '+item.name} type="checkbox" checked={checked.includes(item.id)} onChange={e=>check(e.target.checked?[...checked,item.id]:checked.filter(id=>id!==item.id))}/>
                      {isPicture(item) && <button className="bb-thumb" aria-label={'Open photo '+item.name}
                        disabled={busy} onClick={()=>setSelection({item,operation:'preview'})}>
                        <Thumbnail src={'/api/photos/'+item.id+'/image'} />
                      </button>}
                      {item.kind === 'folder' ? (
                        <button disabled={busy} className="w-full break-all text-left" onClick={() => navigate(query ? [item] : [...path, item])}>{item.name}</button>
                      ) : (
                        <a className="block break-all p-3 underline" href={'/api/' + driveFilePath(item)} download>{item.name}</a>
                      )}
                      {item.kind === 'file' && <small className="bb-size">{Number(item.bytes)<1024 ? item.bytes+' B' : (Number(item.bytes)/1024).toFixed(1)+' KiB'}</small>}
                      {item.starred&&<span aria-label={tr("Starred")}>★</span>}
                      {compact&&<small className="modified">{item.modified_at?new Date(item.modified_at).toLocaleDateString():'—'}</small>}
                      <details className="p-1">
                        <summary aria-label={'Actions for ' + item.name} className="cursor-pointer px-2">{tr("Actions")}</summary>
                        <div className="flex flex-wrap gap-1 pt-1">
                          <button onClick={()=>setInfo(item)}>{tr("Details")}</button>
                          <button disabled={busy} onClick={()=>perform(item,'star')}>{item.starred?'Remove star':'Add star'}</button>
                          {item.kind==='file'&&<button onClick={()=>perform(item,'copy')}>{tr("Make a copy")}</button>}
                          {itemActions.filter(action => !action.filesOnly || item.kind === 'file').map(action => (
                            <button key={action.id} disabled={busy} onClick={event => {
                              const menu = event.currentTarget.closest('details');
                              if (menu) menu.open = false;
                              setSelection({ item, operation: action.id });
                            }}>{action.label}</button>
                          ))}
                        </div>
                      </details>
                    </>
                  )}
                </li>
              ))}
            </ul>
            </>
          ) : <p className="bb-empty">{shared?'No active file links.':trash ? 'Trash is empty.' : query ? 'No matching items.' : 'This folder is empty.'}</p>}
          {query && cursor && <button className="mt-3 underline" disabled={busy} onClick={() => void action(async () => {
            const next = await searchItems(query, cursor);
            setItems(current => [...current, ...next.items]);
            setCursor(next.nextCursor);
          })}>{tr("Load more results")}</button>}
          {menu&&<ItemMenu {...menu} close={()=>setMenu(undefined)} choose={key=>perform(menu.item,key)}/>}
          {info&&<Info item={info} close={()=>setInfo(undefined)} versions={()=>{setSelection({item:info,operation:'versions'});setInfo(undefined)}}/>}
          {confirm&&<DriveDialog title={'Move '+checked.length+' items to Trash?'} busy={busy} onClose={()=>setConfirm(false)}>
            <button className="primary" disabled={busy||!checked.length} onClick={()=>void action(()=>changeMany(checked))}>{tr("Confirm move to trash")}</button></DriveDialog>}
          {selection && (
            selection.operation === 'preview'
              ? <PreviewDialog key={selection.item.id} files={files} change={item=>setSelection({item,operation:'preview'})} item={selection.item} onClose={() => setSelection(undefined)} />
              : selection.operation === 'share'
                ? <ShareDialog item={selection.item} onClose={() => {setSelection(undefined);if(shared)refresh()}} />
                : selection.operation === 'versions'
                  ? <VersionsDialog item={selection.item} onClose={() => setSelection(undefined)} onChange={refresh}
                      onUpload={(file, item) => uploadFile(file, undefined, item)} uploading={busy} progress={progress} revision={revision} uploadError={error} />
                  : <ChangeItemDialog item={selection.item} operation={selection.operation} onClose={() => setSelection(undefined)} onChange={finishItemChange} onOptimistic={optimisticItem} />
          )}
        </section>
      ) : !account && (
        <div className="bb-auth">
          <div className="bb-intro">
            <p>{translate('PERSONAL CLOUD','निजी क्लाउड')}</p>
            <h2>{translate('Ghar ki photos.', 'घर की तस्वीरें।')}<br /><span>{translate('Family Locker.', 'फ़ैमिली लॉकर।')}</span></h2>
            <div aria-hidden="true" className="bb-art" />
          </div>
        <section className="bb-login">
          <h2 className="mb-5 text-2xl font-semibold">{mode === 'login' ? translate('Sign in', 'साइन इन') : translate('Create account', 'खाता बनाएँ')}</h2>
          <form onSubmit={authenticate} className="grid gap-4">
            <label className="grid gap-1">{translate('Email', 'ईमेल')}<input required type="email" name="email" autoComplete="email" /></label>
            <label className="grid gap-1">{translate('Password', 'पासवर्ड')}<input required minLength={12} maxLength={128} type="password" name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {needsCode && mode === 'login' && <label className="grid gap-1">{tr("Authenticator or recovery code")}
              <input autoFocus required name="code" maxLength={64} autoComplete="one-time-code" />
            </label>}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" onChange={event => {
              const input = event.currentTarget.form?.elements.namedItem('password');
              if (input instanceof HTMLInputElement) input.type = event.currentTarget.checked ? 'text' : 'password';
            }} />{translate('Show characters', 'अक्षर दिखाएँ')}</label>
            {mode === 'signup' && <p className="text-sm">{translate('Use at least 12 characters.', 'कम से कम 12 अक्षर रखें।')}</p>}
            <button disabled={busy} className="primary">{mode === 'login' ? translate('Sign in', 'साइन इन') : translate('Create account', 'खाता बनाएँ')}</button>
          </form>
          <button className="mt-3 underline" disabled={busy} onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setNeedsCode(false); setError(''); }}>
            {mode === 'login' ? translate('Create an account', 'नया खाता बनाएँ') : translate('Use an existing account', 'मौजूदा खाते से साइन इन करें')}
          </button>
        </section></div>
      )}
    </main></WorkspaceLanguage.Provider>
  );
}
