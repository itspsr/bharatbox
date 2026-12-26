'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Readers, Incoming, readPeople } from './photo-tools';
import { Thumbnail } from './file-preview';
import { ShareDialog } from './share-dialog';
import { request } from './api';
import { Skeleton } from './workspace-loading';
import { DriveDialog } from './drive-dialog';

type Photo = {
  id: string; bytes: string; name: string; uploadedAt: string; capturedAt: string | null; camera: string | null;
  width: number | null; height: number | null; latitude: number | null; longitude: number | null;
  media:'photo'|'video'|'document'; color?:string|null; blurhash?:string|null; labels:string[]; manual:string[]; digest: string | null; albums: string[];
};
type Album = { id: string; name: string; shared: boolean; expiresAt?: string };
async function library() {
  const [photos, albums] = await Promise.all([request<Photo[]>('collections'), request<Album[]>('albums')]);
  return { photos, albums };
}

const collections = [
  ['recent','Recently saved','◷'],['favourites','Favourites','♥'],['selfies','Selfies','☺'],
  ['videos','Videos','▶'],['portraits','Portraits','◉'],['duplicates','Duplicates','❐'],['documents','Documents','▤']
];
export function Photos() {
  const [{ photos, albums }, setLibrary] = useState<{ photos: Photo[]; albums: Album[] }>({ photos: [], albums: [] });
  const [busy, setBusy] = useState(true);
  const [jobs,setJobs]=useState<{counts:Record<string,number>;paused:boolean}>();
  const loadJobs=useCallback(()=>request<{counts:Record<string,number>;paused:boolean}>('photos/jobs').then(setJobs).catch(()=>{}),[]);
  useEffect(()=>{void loadJobs();const timer=setInterval(()=>void loadJobs(),5000);return ()=>clearInterval(timer);},[loadJobs]);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('');
  const [name, setName] = useState('');
  const [credit, setCredit] = useState(false);
  const [link, setLink] = useState('');
  const [movie,setMovie] = useState<Photo | null>(null);
  const [slideshow,setSlideshow] = useState(false);
  const [selected, setSelected] = useState('');
  const [query,setQuery]=useState('');
  const [windowed,setWindowed]=useState({key:'',limit:120});
  const more=useRef<HTMLDivElement>(null);
  const [groups,setGroups]=useState<string[][]>([]);
  const [person,setPerson]=useState(0);
  const [days,setDays]=useState(7);
  const [sharing,setSharing]=useState(false);
  const [zoom,setZoom]=useState(false);
  const album = albums.find(a => a.id === filter);
  const active = photos.find(p => p.id === selected);
  const pictures=photos.filter(p=>p.media==="photo");
  const pending = pictures.filter(p => !p.digest);
  const counts = new Map<string, number>();
  for (const p of photos) if (p.digest) counts.set(p.digest, (counts.get(p.digest) ?? 0) + 1);
  const matches=new Set(groups[person]);
  function includes(p:Photo,key:string){
    if(key==='recent') return p.media==='photo';
    if(key==='videos') return p.media==='video';
    if(key==='documents') return p.media==='document'||p.labels.includes(key);
    if(key==='duplicates') return !!p.digest && Number(counts.get(p.digest))>1;
    if(key==='people') return matches.has(p.id);
    if(!key) return p.media==='photo';
    return p.labels.includes(key)||p.albums.includes(key);
  }
  const visible = photos.filter(p => [p.name,p.camera,new Date(p.capturedAt??p.uploadedAt).getFullYear()].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .filter(p=>includes(p,filter));
  if(!filter) visible.sort((a,b)=>Date.parse(b.capturedAt??b.uploadedAt)-Date.parse(a.capturedAt??a.uploadedAt));
  if (filter === 'duplicates') visible.sort((a,b) => (a.digest ?? '').localeCompare(b.digest ?? ''));
  const pageKey=filter+'\0'+query+'\0'+person;
  const limit=windowed.key===pageKey?windowed.limit:120;
  const nextPage=useCallback(()=>setWindowed(current=>({key:pageKey,limit:(current.key===pageKey?current.limit:120)+120})),[pageKey]);
  useEffect(()=>{
    if(!more.current||limit>=visible.length||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))nextPage();},{rootMargin:'300px'});
    observer.observe(more.current);
    return ()=>observer.disconnect();
  },[limit,visible.length,nextPage]);
  const sections=new Map<string,Photo[]>();
  for (const photo of visible.slice(0,limit)) {
    const date=filter==='duplicates'?'Exact duplicates':new Date(filter==="recent"?photo.uploadedAt:photo.capturedAt??photo.uploadedAt).toLocaleDateString(undefined,{dateStyle:'long'});
    if(!sections.has(date)) sections.set(date,[]);
    sections.get(date)?.push(photo);
  }
  const ordered=visible.filter(p=>p.media==="photo");
  function step(direction:number){
    if(!ordered.length) return;
    setZoom(false);
    setSelected(ordered[(ordered.findIndex(p=>p.id===selected)+direction+ordered.length)%ordered.length].id);
  }
  useEffect(()=>{
    if (!slideshow || !active || sharing || busy || ordered.length<2) return;
    const timer = window.setTimeout(()=>step(1),5000);
    return ()=>window.clearTimeout(timer);
  });
  function choose(value:string){
    setFilter(value);setLink('');setQuery('');setMessage('');
  }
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
  return <section className="bb-photos grid gap-4" aria-label="Photos">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-2xl font-semibold">Photos</h2>
      {filter!=='incoming' && filter!=='collections' && <input type="search" className="grow" aria-label="Search photos" placeholder="Search name, camera or year" value={query} onChange={e=>setQuery(e.target.value)}/>}
    </div>
    <div className="bb-collections">{[['','Timeline'],['collections','Collections'],['people','People'],['incoming','Shared with me']].map(([value,label])=>
      <button key={value} disabled={busy} aria-pressed={value===filter} onClick={()=>choose(value)}>{label}</button>)}</div>
    {filter==='incoming' ? <Incoming/> : <>
    {(filter==='collections'||!filter&&!query) && <div>
      <div className="flex items-center justify-between"><h3>Collections</h3><span>{pictures.length} photos</span></div>
      <div className="bb-shelves">{collections.map(([key,label,icon])=>{
        const list=photos.filter(p=>includes(p,key));
        const cover=list.find(p=>p.media==='photo');
        return <button key={key} disabled={busy} onClick={()=>choose(key)}>
          {cover && <Thumbnail src={'/api/photos/'+cover.id+'/image?size=320'} blurhash={cover.blurhash} color={cover.color}/>}
          <span aria-hidden="true">{icon}</span><b>{label}</b><small>{list.length}</small>
        </button>;
      })}</div>
      {albums.length>0 && <><h3>My albums</h3><div className="bb-shelves">{albums.map(a=>{
        const members=pictures.filter(p=>p.albums.includes(a.id));
        return <button key={a.id} disabled={busy} onClick={()=>choose(a.id)}>
          {members.length>0 && <Thumbnail src={'/api/photos/'+members[0].id+'/image'}/>}
          <span>{a.shared?'↗':'▧'}</span><b>{a.name}</b><small>{members.length}</small>
        </button>;
      })}</div></>}
    </div>}
    {collections.some(c=>c[0]===filter) && <div className="flex flex-wrap items-center gap-3">
      <button onClick={()=>choose('collections')}>← Collections</button>
      <strong>{collections.find(c=>c[0]===filter)?.[1]} · {visible.length}</strong>
    </div>}
    {filter==='people' && <div className="grid gap-2">
      <p>Import local face groups with consent. Matches may be wrong. Leaving Photos clears them.</p>
      <a className="underline" href="https://github.com/itspsr/bharatbox/tree/main/ai" target="_blank" rel="noreferrer">How to generate people.json</a>
      <input aria-label="Import face groups" type="file" accept=".json" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';
        if(!file)return;
        try{
          const next=await readPeople(file,new Set(pictures.map(p=>p.id)));
          setPerson(0);setGroups(next);setMessage(next.length?'':'No repeated matches in this library.');
        } catch {setMessage('Choose a valid people.json under 4 MB.');}
      }}/>
      <div className="bb-collections">{groups.map((ids,i)=><button key={i} aria-pressed={person===i} onClick={()=>setPerson(i)}>
        Group {i+1} · {ids.length}</button>)}
        {!!groups.length && <button onClick={()=>{setGroups([]);setPerson(0);}}>Clear groups</button>}</div>
    </div>}
    <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
      <select aria-label="Photo collection" value={filter} onChange={e => choose(e.target.value)}>
        <option value="people">People</option><option value="">Timeline</option><option value="collections">Collections</option>
        {collections.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        {albums.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
      </select>
      <button onClick={() => void run()}>Refresh</button>
      {pending.length > 0 && <button className="primary" onClick={() => void run(scan)}>Index {pending.length} photos</button>}
    </fieldset>
    <details className="bb-new"><summary>New album</summary>
    <form className="flex flex-wrap gap-2" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        const a = await request<Album>('albums','POST',{ name });
        choose(a.id); setName('');
      });
    }}>
      <input required maxLength={120} aria-label="New album name" placeholder="Album name" value={name} onChange={e => setName(e.target.value)} />
      <button disabled={busy || !name.trim()}>Create album</button>
    </form></details>
    {album && <fieldset className="panel grid gap-2 rounded-xl p-4" disabled={busy}>
      <Readers key={album.id} id={album.id}/>
      <p>Open a photo on the timeline to add it. Anyone with the link can see previews of current and future album contents, including updated file versions.</p>
      <div className="flex flex-wrap gap-2">
        <label>Expire after <select value={days} onChange={e=>setDays(Number(e.target.value))}>{[1,7,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
        <button onClick={() => void run(async () => {
          const result = await request<{token:string}>('albums/' + album.id + '/share','POST',{days});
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
      {album.shared && album.expiresAt && <p>Expires {new Date(album.expiresAt).toLocaleString()}</p>}
      {link && <label><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> Show Powered by BharatBox on the copied link</label>}
      {link && <button onClick={async()=>{try{await navigator.clipboard.writeText(credit ? link.replace('/album#', '/album?credit=1#') : link);setMessage('Copied link.');}catch{setMessage('Select the link and copy manually.');}}}>Copy link</button>}
      {link && <input aria-label="Album share link" readOnly value={credit ? link.replace('/album#', '/album?credit=1#') : link} onFocus={e => e.currentTarget.select()} />}
    </fieldset>}
    {status}
    {jobs&&<details className="panel rounded-xl p-3"><summary>Photo processing · {jobs.counts.ready??0} ready</summary>
      <p>{jobs.counts.queued??0} queued · {jobs.counts.running??0} processing · {jobs.counts.failed??0} failed</p>
      <button onClick={()=>void request<{queued:number}>('photos/jobs/backfill','POST').then(r=>{setMessage(r.queued+' older photos queued');void loadJobs()}).catch(()=>setMessage('Could not queue older photos.'))}>Process older photos (up to 100)</button>
      <button onClick={()=>void request('photos/jobs/pause','PUT',{paused:!jobs.paused}).then(loadJobs).catch(()=>setMessage('Could not change processing preference.'))}>{jobs.paused?'Resume older photos':'Pause older photos'}</button>
    </details>}
    {busy&&!photos.length&&!message&&<Skeleton label="Loading photos"/>}
    {!busy && filter!=="collections" && !visible.length && <p>No items in this collection.</p>}
    {!pictures.length && !busy && <p>Upload JPEG, PNG, GIF or WebP files in Drive. Previews support up to 32 MiB and 50 megapixels.</p>}
    {Array.from(sections,([date,list])=><section key={date}>
      <h3>{date}</h3>
      <div className="bb-mosaic" onKeyDown={e=>{
        const grid=e.currentTarget;
        const buttons=Array.from(grid.querySelectorAll('button'));
        const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
        const delta=({ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols} as Record<string,number>)[e.key];
        if(delta){
          const all=Array.from(grid.closest('.bb-photos')!.querySelectorAll<HTMLButtonElement>('.bb-mosaic button'));
          const next=all[all.indexOf(e.target as HTMLButtonElement)+delta];
          if(next && buttons.length){e.preventDefault();next.focus();}
        }
      }}>
        {list.map(p=>p.media==="video" ? <button key={p.id} className="bb-asset" onClick={()=>setMovie(p)}><strong>▶ Play video</strong><span>{p.name}</span></button> : p.media!=="photo" ? <a key={p.id} className="bb-asset" download href={"/api/drive/files/"+p.id}><strong>▤ Document</strong><span>{p.name}</span><small>Download ↓</small></a> : <button key={p.id} aria-label={p.name} title={p.name} onClick={()=>{setSelected(p.id);setZoom(false);}}>
          <Thumbnail src={'/api/photos/'+p.id+'/image?size=320'} blurhash={p.blurhash} color={p.color}/>
          {p.labels.includes("favourites") && <span className="bb-heart">♥</span>}
          {p.digest && Number(counts.get(p.digest))>1 && <small>{counts.get(p.digest)} copies</small>}
        </button>)}
      </div></section>)}
    {limit<visible.length&&<div ref={more} className="text-center p-3"><button onClick={nextPage}>Load more ({Math.min(120,visible.length-limit)})</button></div>}
    {movie && <DriveDialog title={movie.name} onClose={()=>setMovie(null)} busy={false}>
      <video controls playsInline preload="metadata" style={{width:'100%',maxHeight:'65vh'}} src={'/api/drive/files/'+movie.id+'/video'}/>
      <a download href={'/api/drive/files/'+movie.id}>Download original</a>
    </DriveDialog>}
    {active && sharing && <ShareDialog item={{...active,kind:'file',parent_id:null}} onClose={()=>setSharing(false)}/>}
    {active && !sharing && <DriveDialog title={active.name} onClose={() => {setSlideshow(false);setSelected('');}} busy={busy}>
      <div className="bb-viewer" onKeyDown={e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
      }}>
        <div className="bb-collections">
          {ordered.length>1 && <button aria-pressed={slideshow} onClick={()=>setSlideshow(!slideshow)}>{slideshow?'Pause slideshow':'Slideshow'}</button>}
          {filter==='duplicates' && active.digest && Number(counts.get(active.digest))>1 &&
            <button disabled={busy} onClick={()=>{
              setSlideshow(false);
              if(!window.confirm('Move '+active.name+' to Trash? Other copies stay in your library.')) return;
              void run(async()=>{await request('drive/items/'+active.id+'/trash','POST');setSelected('');});
            }}>Move this copy to Trash</button>}
          <button onClick={()=>step(-1)}>← Previous</button><button onClick={()=>step(1)}>Next →</button>
          <button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button>
          <button disabled={busy} aria-pressed={active.labels.includes('favourites')} onClick={()=>void run(()=>request('collections/'+active.id+'/favourites','PUT',{enabled:!active.labels.includes('favourites')}))}>{active.labels.includes('favourites')?'♥ Favourite':'♡ Favourite'}</button>
          <button disabled={busy} onClick={()=>setSharing(true)}>Share original</button>
          <a download href={'/api/drive/files/'+active.id}>Download</a>
        </div>
        <div className="bb-stage"><Image unoptimized src={'/api/photos/'+active.id+'/image'} alt={active.name} width={960} height={960} className={zoom?'enlarged':''}/></div>
      </div>
      <p>{active.capturedAt ? 'Taken ' : 'Uploaded '}{new Date(active.capturedAt ?? active.uploadedAt).toLocaleString()}</p>
      {active.width && <p>{active.width} × {active.height} {active.camera}</p>}
      {active.latitude !== null && active.longitude !== null && <a className="underline" rel="noreferrer" target="_blank"
        href={'https://www.openstreetmap.org/?mlat=' + active.latitude + '&mlon=' + active.longitude}>
        View on OpenStreetMap (shares coordinates)
      </a>}
      {status}
    {busy&&!photos.length&&!message&&<Skeleton label="Loading photos"/>}
      <fieldset disabled={busy} className="mt-4 grid gap-2">
        <legend>Collections &amp; albums</legend>
        {collections.filter(([k])=>['selfies','portraits','documents'].includes(k)).map(([k,label])=>{
          const auto=active.labels.includes(k)&&!active.manual.includes(k);
          return <label key={k}><input type="checkbox" checked={active.labels.includes(k)} disabled={auto}
            onChange={e=>{const enabled=e.target.checked;void run(()=>request('collections/'+active.id+'/'+k,'PUT',{enabled}));}}/> {label}{auto?' (automatic)':''}</label>;
        })}
        {!albums.length && <p>Create an album from the timeline first.</p>}
        {albums.map(a => <label key={a.id} className="flex items-center gap-2">
          <input type="checkbox" checked={active.albums.includes(a.id)} onChange={e => {
            const method = e.target.checked ? 'PUT' : 'DELETE';
            void run(() => request('albums/' + a.id + '/photos/' + active.id, method));
          }} />{a.name}{a.shared && ' (shared)'}
        </label>)}
      </fieldset>
    </DriveDialog>}
    </>}
  </section>;
}
