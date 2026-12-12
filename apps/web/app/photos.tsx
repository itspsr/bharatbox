'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { request } from './api';
import { DriveDialog } from './drive-dialog';

type Photo = {
  id: string; name: string; uploadedAt: string; capturedAt: string | null; camera: string | null;
  width: number | null; height: number | null; latitude: number | null; longitude: number | null;
  digest: string | null; albums: string[];
};
type Album = { id: string; name: string; shared: boolean };
async function library() {
  const [photos, albums] = await Promise.all([request<Photo[]>('photos'), request<Album[]>('albums')]);
  return { photos, albums };
}

export function Photos() {
  const [{ photos, albums }, setLibrary] = useState<{ photos: Photo[]; albums: Album[] }>({ photos: [], albums: [] });
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('');
  const [name, setName] = useState('');
  const [link, setLink] = useState('');
  const [selected, setSelected] = useState('');
  const album = albums.find(a => a.id === filter);
  const active = photos.find(p => p.id === selected);
  const pending = photos.filter(p => !p.digest);
  const counts = new Map<string, number>();
  for (const p of photos) if (p.digest) counts.set(p.digest, (counts.get(p.digest) ?? 0) + 1);
  const visible = photos.filter(p => filter === 'duplicates' ? p.digest && Number(counts.get(p.digest)) > 1 :
    !filter || p.albums.includes(filter));
  if (filter === 'duplicates') visible.sort((a,b) => (a.digest ?? '').localeCompare(b.digest ?? ''));
  useEffect(() => {
    let current = true;
    library().then(data => { if (current) setLibrary(data); })
      .catch(() => { if (current) setMessage('Unable to load photos.'); })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, []);
  async function run(task?: () => Promise<unknown>) {
    setBusy(true);
    setMessage('');
    try {
      await task?.();
      setLibrary(await library());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update photos.');
    } finally { setBusy(false); }
  }
  async function scan() {
    const failed: string[] = [];
    for (const [i,p] of pending.entries()) {
      setMessage('Reading metadata ' + (i + 1) + ' / ' + pending.length);
      try { await request('photos/' + p.id + '/index', 'POST'); }
      catch { failed.push(p.name); }
    }
    setMessage(failed.length ? 'Unable to read ' + failed.join(', ') : 'Index updated.');
  }
  const status = message && <p role="status" className="break-all">{message}</p>;
  return <section className="grid gap-4" aria-label="Photos">
    <h2 className="text-2xl font-semibold">Photos</h2>
    <p>Upload JPEG, PNG, WebP or GIF in Drive. Index images up to 32 MiB and 50 megapixels to find duplicates and read private camera and location details.</p>
    <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
      <select aria-label="Photo collection" value={filter} onChange={e => { setFilter(e.target.value); setLink(''); }}>
        <option value="">Timeline</option><option value="duplicates">Exact duplicates</option>
        {albums.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
      </select>
      <button onClick={() => void run()}>Refresh</button>
      {pending.length > 0 && <button className="primary" onClick={() => void run(scan)}>Index {pending.length} photos</button>}
    </fieldset>
    <form className="flex flex-wrap gap-2" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        const a = await request<Album>('albums','POST',{ name });
        setFilter(a.id); setName(''); setLink('');
      });
    }}>
      <input required maxLength={120} aria-label="New album name" placeholder="Album name" value={name} onChange={e => setName(e.target.value)} />
      <button disabled={busy || !name.trim()}>Create album</button>
    </form>
    {album && <fieldset className="panel grid gap-2 rounded-xl p-4" disabled={busy}>
      <p>Open a photo on the timeline to add it. Anyone with the link can see previews of current and future album contents, including updated file versions.</p>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => void run(async () => {
          const result = await request<{token:string}>('albums/' + album.id + '/share','POST');
          setLink(location.origin + '/album#' + result.token);
        })}>{album.shared ? 'Replace share link' : 'Create share link'}</button>
        {album.shared && <button onClick={() => void run(async () => {
          await request('albums/' + album.id + '/share','DELETE'); setLink('');
        })}>Revoke link</button>}
        <button onClick={() => {
          if (confirm('Delete this album and revoke its link? Files stay in Drive.')) void run(async () => {
            await request('albums/' + album.id,'DELETE'); setFilter(''); setLink('');
          });
        }}>Delete album</button>
      </div>
      {link && <input aria-label="Album share link" readOnly value={link} onFocus={e => e.currentTarget.select()} />}
    </fieldset>}
    {status}
    {!busy && !visible.length && <p>No photos in this view.</p>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {visible.map(p => <button key={p.id} className="panel grid min-w-0 gap-1 rounded-xl p-2 text-left" onClick={() => setSelected(p.id)}>
        <Image unoptimized src={'/api/photos/' + p.id + '/image'} alt="" width={320} height={320} className="aspect-square w-full rounded-lg object-cover" />
        <span className="truncate">{p.name}</span>
        <small>{new Date(p.capturedAt ?? p.uploadedAt).toLocaleDateString()}</small>
        {p.digest && Number(counts.get(p.digest)) > 1 && <small>{counts.get(p.digest)} copies</small>}
      </button>)}
    </div>
    {active && <DriveDialog title={active.name} onClose={() => setSelected('')} busy={busy}>
      <Image unoptimized src={'/api/photos/' + active.id + '/image'} alt={active.name} width={960} height={960} className="max-h-[42vh] w-full object-contain" />
      <p>{active.capturedAt ? 'Taken ' : 'Uploaded '}{new Date(active.capturedAt ?? active.uploadedAt).toLocaleString()}</p>
      {active.width && <p>{active.width} × {active.height} {active.camera}</p>}
      {active.latitude !== null && active.longitude !== null && <a className="underline" rel="noreferrer" target="_blank"
        href={'https://www.openstreetmap.org/?mlat=' + active.latitude + '&mlon=' + active.longitude}>
        View on OpenStreetMap (shares coordinates)
      </a>}
      {status}
      <fieldset disabled={busy} className="mt-4 grid gap-2">
        <legend>Albums</legend>
        {!albums.length && <p>Create an album from the timeline first.</p>}
        {albums.map(a => <label key={a.id} className="flex items-center gap-2">
          <input type="checkbox" checked={active.albums.includes(a.id)} onChange={e => {
            const method = e.target.checked ? 'PUT' : 'DELETE';
            void run(() => request('albums/' + a.id + '/photos/' + active.id, method));
          }} />{a.name}{a.shared && ' (shared)'}
        </label>)}
      </fieldset>
    </DriveDialog>}
  </section>;
}
