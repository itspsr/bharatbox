'use client';
import { Vault } from './vault';
import { Photos } from './photos';

import { useEffect, useState, type FormEvent } from 'react';

import { ApiError, request, type Account } from './api';
import { Sheets } from './sheets';
import { Notes } from './notes';
import { Reminders } from './reminders';
import { SecuritySettings } from './security-settings';
import { transmit, type PendingUpload } from './upload';

import { ChangeItemDialog, VersionsDialog, type Operation } from './drive-item-actions';
import { driveFilePath, loadItems, searchItems, type Folder, type Item } from './drive-model';
import { PreviewDialog, Thumbnail, isPicture } from './file-preview';
import { ShareDialog } from './share-dialog';

type WorkspaceView = 'drive' | 'notes' | 'reminders' | 'photos' | 'vault' | 'sheets';

function landingView(): WorkspaceView {
  return new URLSearchParams(window.location.search).get('view') === 'reminders' ? 'reminders' : 'drive';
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
  const [hindi, setHindi] = useState(false);
  function translate(english: string, translation: string) {
    return hindi ? translation : english;
  }
  useEffect(() => {
    const apply = () => {
      const lang = localStorage.getItem('bharatbox-language') === 'hi' ? 'hi' : 'en';
      document.documentElement.lang = lang;
      setHindi(lang === 'hi');
    };
    apply();
    window.addEventListener('storage', apply);
    return () => window.removeEventListener('storage', apply);
  }, []);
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
  const [notesOpened, setNotesOpened] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<{ item: Item; operation: Operation }>();
  const [loadedRevision, setLoadedRevision] = useState(-1);
  const parent = path.at(-1)?.id;

  function refresh() {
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
    const results = trash ? request<Item[]>('drive/trash') : query ? searchItems(query) : loadItems(parent);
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
  }, [account, parent, query, trash, revision, view]);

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
      await request('drive/folders', 'POST', { name, parent });
      form.reset();
      refresh();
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
    setTrash(false);
    setQuery(value.trim());
    refresh();
  }

  function showTrash() {
    setError('');
    setItems([]);
    setCursor(null);
    setTrash(true);
    setQuery('');
    refresh();
  }

  function finishItemChange() {
    setSelection(undefined);
    setError('');
    refresh();
  }

  function activateView(destination: WorkspaceView) {
    setError('');
    setSecurity(false);
    setView(destination);
    if (destination === 'notes') setNotesOpened(true);
  }

  function returnToSignIn() {
    setAccount(undefined);
    setSecurity(false);
    setView('drive');
    setNotesOpened(false);
    setMode('login');
    setNeedsCode(false);
    setSelection(undefined);
    navigate([]);
  }

  const visibleItems = order === 'default' ? items : [...items].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    if (order === 'size' && a.kind === 'file') return Number(b.bytes) - Number(a.bytes);
    return a.name.localeCompare(b.name, hindi ? 'hi' : 'en', { numeric: true }) * (order === 'reverse' ? -1 : 1);
  });
  return (
    <main className="bb-shell mx-auto max-w-6xl px-4 py-5 md:px-8">
      <header className="bb-head mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="bb-brand text-2xl font-bold tracking-tight">BharatBox</h1>
        <button className="underline" lang={hindi ? 'en' : 'hi'} onClick={() => {
          const lang = hindi ? 'en' : 'hi';
          localStorage.setItem('bharatbox-language', lang);
          document.documentElement.lang = lang;
          setHindi(!hindi);
        }}>{hindi ? 'English' : 'हिन्दी'}</button>
        {account && <div className="flex flex-wrap justify-end">
          <button disabled={busy} onClick={() => { setSecurity(!security); setError(''); }}>
            {security ? translate('Back to workspace', 'वापस जाएँ') : translate('Security settings', 'सुरक्षा सेटिंग्स')}
          </button>
          <button disabled={busy} onClick={() => void action(async () => {
            await request('auth/session', 'DELETE');
            returnToSignIn();
          })}>{translate('Sign out', 'साइन आउट')}</button>
        </div>}
      </header>
      {account && <nav aria-label={translate('Workspace', 'कार्यस्थान')} className="bb-tabs mb-5 flex flex-wrap gap-2">
        <button type="button" aria-current={!security && view === 'drive' ? 'page' : undefined} disabled={busy} onClick={() => activateView('drive')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h7l2 3h9v11H3Z" /></svg>{translate('Files', 'फ़ाइलें')}</button>
        <button type="button" aria-current={!security && view === 'notes' ? 'page' : undefined} disabled={busy} onClick={() => activateView('notes')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h14v13l-5 5H5ZM9 8h6M9 12h5M14 21v-5h5" /></svg>{translate('Notes', 'नोट्स')}</button>
        <button type="button" aria-current={!security && view === 'reminders' ? 'page' : undefined} disabled={busy} onClick={() => activateView('reminders')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20h4" /></svg>{translate('Reminders', 'रिमाइंडर')}</button>
        <button type="button" aria-current={!security && view === 'sheets' ? 'page' : undefined} disabled={busy} onClick={() => activateView('sheets')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3ZM3 10h18M3 15h18M10 4v16" /></svg>{translate('Sheets', 'शीट्स')}</button>
        <button type="button" aria-current={!security && view === 'vault' ? 'page' : undefined} disabled={busy} onClick={() => activateView('vault')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></svg>{translate('Vault', 'तिजोरी')}</button>
        <button type="button" aria-current={!security && view === 'photos' ? 'page' : undefined} disabled={busy} onClick={() => activateView('photos')}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 8h1" /></svg>{translate('Photos', 'फ़ोटो')}</button>
        <div className="bb-meter">
          <strong>{translate('Storage', 'स्टोरेज')}</strong>
          <progress max={Math.max(1, Number(account.quota_bytes))} value={Number(account.used_bytes)} aria-label={translate('Storage used', 'इस्तेमाल किया गया स्टोरेज')} />
          <small>{(Number(account.used_bytes)/1048576).toFixed(1)} / {(Number(account.quota_bytes)/1048576).toFixed(1)} MiB</small>
        </div>
      </nav>}
      {error && <p role="alert" className="mb-4 font-medium">{error}</p>}
      {account && !security && view === 'sheets' && <Sheets />}
      {account && !security && view === 'vault' && <Vault key={account.id} onChange={refresh} />}
      {account && !security && view === 'photos' && <Photos key={account.id} />}
      {account && notesOpened && <div hidden={security || view !== 'notes'}><Notes key={account.id} accountId={account.id} /></div>}
      {account && security ? <SecuritySettings account={account} onAccountChange={updated => setAccount(current => current?.email === updated.email ? updated : current)} onSignOut={returnToSignIn} /> : account && view === 'reminders' ? <Reminders key={account.id} /> : account && view === 'drive' ? (
        <section className="bb-drive panel rounded-2xl p-5 md:p-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-2xl font-semibold">{translate('My files', 'मेरी फ़ाइलें')}</h2><p className="break-all text-sm opacity-75">{account.email}</p></div>
            <button disabled={busy} onClick={showTrash}>{translate('Trash', 'कूड़ेदान')}</button>
          </div>
          <form className="mb-3 flex flex-wrap gap-3" onSubmit={findItems}>
            <input name="query" aria-label={translate('Search Drive', 'ड्राइव में खोजें')} placeholder={translate('Search Drive', 'ड्राइव में खोजें')} maxLength={200} required />
            <button className="primary" disabled={busy}>{translate('Search', 'खोजें')}</button>
          </form>
          <nav aria-label="Current folder" className="mb-4 flex flex-wrap">
            <button disabled={busy} onClick={() => navigate([])}>{translate('Drive', 'ड्राइव')}</button>
            {!trash && !query && path.map((folder, index) => <button disabled={busy} key={folder.id} onClick={() => navigate(path.slice(0, index + 1))}>/ {folder.name}</button>)}
          </nav>
          {trash && <h2 className="mb-4 text-xl font-semibold">{translate('Trash', 'कूड़ेदान')}</h2>}
          {query && <h2 className="mb-4 break-all text-xl font-semibold">Results for “{query}”</h2>}
          {!trash && !query && <>
          <form className="mb-6 flex flex-wrap gap-3" onSubmit={createFolder}>
            <input name="name" aria-label={translate('Folder name', 'फ़ोल्डर का नाम')} placeholder={translate('Folder name', 'फ़ोल्डर का नाम')} required maxLength={255} />
            <button disabled={busy} className="primary">{translate('Create folder', 'फ़ोल्डर बनाएँ')}</button>
          </form>
          <div className="bb-drop mb-5 rounded-lg border border-dashed p-4" onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file && !busy) uploadFile(file);
          }}>
            <label className="grid gap-2">{translate('Upload a file or drop it here', 'फ़ाइल अपलोड करें या यहाँ छोड़ें')}
              <input aria-label={translate('Upload a file', 'फ़ाइल अपलोड करें')} type="file" disabled={busy} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) uploadFile(file);
              }} />
            </label>
            {progress !== undefined && <progress aria-label="Upload progress" value={progress} max={100} className="mt-3 w-full" />}
          </div>
          {uploads.filter(upload => upload.parent_id === (parent ?? null)).map(upload => (
            <div key={upload.id} className="panel mb-3 rounded-lg p-3">
              <label className="grid gap-2">Resume {upload.name}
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
          {loadedRevision !== revision ? <p role="status">Loading items…</p> : items.length ? (
            <>
            <div className="bb-tools">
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
                <li aria-label={item.name} data-kind={item.kind} className="bb-item panel grid content-start gap-1 rounded-lg p-2" key={item.id}>
                  {trash ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-1">
                      <span className="break-all">{item.name}</span>
                      <button disabled={busy} onClick={() => setSelection({ item, operation: 'restore' })}>Restore</button>
                    </div>
                  ) : (
                    <>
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
                      <details className="p-1">
                        <summary aria-label={'Actions for ' + item.name} className="cursor-pointer px-2">Actions</summary>
                        <div className="flex flex-wrap gap-1 pt-1">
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
          ) : <p>{trash ? 'Trash is empty.' : query ? 'No matching items.' : 'This folder is empty.'}</p>}
          {query && cursor && <button className="mt-3 underline" disabled={busy} onClick={() => void action(async () => {
            const next = await searchItems(query, cursor);
            setItems(current => [...current, ...next.items]);
            setCursor(next.nextCursor);
          })}>Load more results</button>}
          {selection && (
            selection.operation === 'preview'
              ? <PreviewDialog item={selection.item} onClose={() => setSelection(undefined)} />
              : selection.operation === 'share'
                ? <ShareDialog item={selection.item} onClose={() => setSelection(undefined)} />
                : selection.operation === 'versions'
                  ? <VersionsDialog item={selection.item} onClose={() => setSelection(undefined)} onChange={refresh}
                      onUpload={(file, item) => uploadFile(file, undefined, item)} uploading={busy} progress={progress} revision={revision} uploadError={error} />
                  : <ChangeItemDialog item={selection.item} operation={selection.operation} onClose={() => setSelection(undefined)} onChange={finishItemChange} />
          )}
        </section>
      ) : !account && (
        <div className="bb-auth">
          <div className="bb-intro">
            <p>{translate('PERSONAL CLOUD','निजी क्लाउड')}</p>
            <h2>{translate('Your cloud.', 'आपका क्लाउड।')}<br /><span>{translate('Your server.', 'आपका सर्वर।')}</span></h2>
            <div aria-hidden="true" className="bb-art" />
          </div>
        <section className="bb-login">
          <h2 className="mb-5 text-2xl font-semibold">{mode === 'login' ? translate('Sign in', 'साइन इन') : translate('Create account', 'खाता बनाएँ')}</h2>
          <form onSubmit={authenticate} className="grid gap-4">
            <label className="grid gap-1">{translate('Email', 'ईमेल')}<input required type="email" name="email" autoComplete="email" /></label>
            <label className="grid gap-1">{translate('Password', 'पासवर्ड')}<input required minLength={12} maxLength={128} type="password" name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {needsCode && mode === 'login' && <label className="grid gap-1">Authenticator or recovery code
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
    </main>
  );
}
