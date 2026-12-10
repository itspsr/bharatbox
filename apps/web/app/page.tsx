'use client';

import { useEffect, useState, type FormEvent } from 'react';

import { ApiError, request, type Account } from './api';
import { SecuritySettings } from './security-settings';
import { transmit, type PendingUpload } from './upload';

type Folder = { id: string; name: string };
type Item = Folder & { kind: 'folder' | 'file' };

export default function Home() {
  const [account, setAccount] = useState<Account>();
  const [path, setPath] = useState<Folder[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [progress, setProgress] = useState<number>();
  const [mode, setMode] = useState('login');
  const [needsCode, setNeedsCode] = useState(false);
  const [security, setSecurity] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const parent = path.at(-1)?.id;

  function load(id?: string) {
    return request<Item[]>('drive/items' + (id ? '?parent=' + encodeURIComponent(id) : ''));
  }

  useEffect(() => {
    request<Account>('account').then(setAccount).catch(error => {
      if (!(error instanceof ApiError && error.status === 401)) setError(error.message);
    });
  }, []);

  function loadUploads() {
    return request<PendingUpload[]>('drive/uploads');
  }

  useEffect(() => {
    if (!account) return;
    let active = true;
    loadUploads().then(result => { if (active) setUploads(result); })
      .catch(error => { if (active) setError(error.message); });
    load(parent).then(result => { if (active) setItems(result); })
      .catch(error => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [account, parent]);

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
      setItems(await load(parent));
    });
  }

  function uploadFile(file: File, existing?: PendingUpload) {
    void action(async () => {
      let upload = existing;
      setProgress(0);
      try {
        if (!upload) {
          const created = await request<{ id: string; partBytes: number }>('drive/uploads', 'POST', { name: file.name, bytes: file.size, parent });
          upload = { ...created, name: file.name.normalize('NFC').trim(), bytes: String(file.size), parent_id: parent ?? null, parts: [] };
        }
        await transmit(file, upload, setProgress);
        await request('drive/uploads/' + upload.id + '/complete', 'POST');
        setItems(await load(parent));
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
    setPath(next);
  }

  function returnToSignIn() {
    setAccount(undefined);
    setSecurity(false);
    setMode('login');
    setNeedsCode(false);
    navigate([]);
  }

  return (
    <main className="mx-auto max-w-4xl px-5 py-10 md:py-20">
      <header className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-4xl font-bold tracking-tight">BharatBox</h1>
        {account && <div className="flex flex-wrap justify-end">
          <button disabled={busy} onClick={() => { setSecurity(!security); setError(''); }}>
            {security ? 'Back to Drive' : 'Security settings'}
          </button>
          <button disabled={busy} onClick={() => void action(async () => {
            await request('auth/session', 'DELETE');
            returnToSignIn();
          })}>Sign out</button>
        </div>}
      </header>
      {error && <p role="alert" className="mb-4 font-medium">{error}</p>}
      {account && security ? <SecuritySettings account={account} onAccountChange={updated => setAccount(current => current?.email === updated.email ? updated : current)} onSignOut={returnToSignIn} /> : account ? (
        <section className="panel rounded-2xl p-5 md:p-8">
          <p className="mb-4 break-all text-sm">{account.email}</p>
          <nav aria-label="Current folder" className="mb-4 flex flex-wrap">
            <button disabled={busy} onClick={() => navigate([])}>Drive</button>
            {path.map((folder, index) => <button disabled={busy} key={folder.id} onClick={() => navigate(path.slice(0, index + 1))}>/ {folder.name}</button>)}
          </nav>
          <form className="mb-6 flex flex-wrap gap-3" onSubmit={createFolder}>
            <input name="name" aria-label="Folder name" placeholder="Folder name" required maxLength={255} />
            <button disabled={busy} className="primary">Create folder</button>
          </form>
          <div className="mb-5 rounded-lg border border-dashed p-4" onDragOver={event => event.preventDefault()} onDrop={event => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file && !busy) uploadFile(file);
          }}>
            <label className="grid gap-2">Upload a file or drop it here
              <input aria-label="Upload a file" type="file" disabled={busy} onChange={event => {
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
              })}>Cancel upload</button>
            </div>
          ))}
          {items.length ? <ul className="grid gap-2 sm:grid-cols-2">{items.map(item => (
            <li className="panel rounded-lg" key={item.id}>{item.kind === 'folder' ?
              <button disabled={busy} className="w-full break-all text-left" onClick={() => navigate([...path, item])}>{item.name}</button> :
              <a className="block break-all p-3 underline" href={'/api/drive/files/' + item.id} download>{item.name}</a>
            }</li>
          ))}</ul> : <p>This folder is empty.</p>}
        </section>
      ) : (
        <section className="panel max-w-md rounded-2xl p-6">
          <h2 className="mb-5 text-2xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
          <form onSubmit={authenticate} className="grid gap-4">
            <label className="grid gap-1">Email<input required type="email" name="email" autoComplete="email" /></label>
            <label className="grid gap-1">Password<input required minLength={12} maxLength={128} type="password" name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {needsCode && mode === 'login' && <label className="grid gap-1">Authenticator or recovery code
              <input autoFocus required name="code" maxLength={64} autoComplete="one-time-code" />
            </label>}
            <button disabled={busy} className="primary">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
          </form>
          <button className="mt-3 underline" disabled={busy} onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setNeedsCode(false); setError(''); }}>
            {mode === 'login' ? 'Create an account' : 'Use an existing account'}
          </button>
        </section>
      )}
    </main>
  );
}
