'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Readers, Incoming, readPeople } from './photo-tools';
import { Thumbnail } from './file-preview';
import { ShareDialog } from './share-dialog';
import { request } from './api';
import { DriveDialog } from './drive-dialog';

import { type Photo, type Album, photoCollections as collections, galleryBatchSize,
  duplicateSummary, groupGallery, matchesCollection, metadataMatcher, memoryMatches, takenDate, parseLocalRanking } from './photo-library';

async function pages(){
  const photos=new Map<string,Photo>();
  let next:string|null=null;
  do {
    const page:{items:Photo[],next:string|null}=await request('collections?limit=500'+(next?'&after='+encodeURIComponent(next):''));
    if(page.next && page.next===next) throw new Error('Gallery cursor did not advance');
    for(const photo of page.items) photos.set(photo.id,photo);
    next=page.next;
  } while(next);
  return Array.from(photos.values());
}

async function library() {
  const [photos, albums] = await Promise.all([pages(), request<Album[]>('albums')]);
  return { photos, albums };
}

const memories = [['on-this-day','On this day'],['one-year-ago','One year ago'],['monthly','This month']] as const;
const thumbnail = (id:string)=>'/api/photos/'+id+'/image?size=320';
function sizeText(bytes:bigint) {
  const mib=Number(bytes)/1048576;
  return mib>=1024 ? (mib/1024).toFixed(2)+' GiB' : mib>=1 ? mib.toFixed(1)+' MiB' : bytes.toLocaleString()+' B';
}

export function Photos() {
  const [{ photos, albums }, setLibrary] = useState<{ photos: Photo[]; albums: Album[] }>({ photos: [], albums: [] });
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState('');
  const [name, setName] = useState('');
  const [credit, setCredit] = useState(false);
  const [link, setLink] = useState('');
  const [movie,setMovie] = useState<Photo | null>(null);
  const [slideshow,setSlideshow] = useState(false);
  const [selected, setSelected] = useState('');
  const [query,setQuery]=useState('');
  const [groups,setGroups]=useState<string[][]>([]);
  const [person,setPerson]=useState(0);
  const [days,setDays]=useState(7);
  const [sharing,setSharing]=useState(false);
  const [zoom,setZoom]=useState(false);
  const [limit,setLimit]=useState(galleryBatchSize);
  const [selectionMode,setSelectionMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState<Set<string>>(new Set());
  const [undoIds,setUndoIds]=useState<string[]>([]);
  const [memoryHidden,setMemoryHidden]=useState(false);
  const [personNames,setPersonNames]=useState<Record<number,string>>({});
  const [localRanking,setLocalRanking]=useState<{query:string;ids:string[]}|null>(null);
  const [gridSize,setGridSize]=useState('comfortable');
  const [grouping,setGrouping]=useState('day');
  const [trash,setTrash]=useState<{id:string;name:string;kind:string;bytes:string}[]>([]);
  const [trashError,setTrashError]=useState('');
  const sentinel=useRef<HTMLDivElement>(null);
  const touchStart=useRef<number|null>(null);
  const now=useMemo(()=>new Date(),[]);
  const album = albums.find(a => a.id === filter);
  const active = photos.find(p => p.id === selected);
  const pictures=useMemo(()=>photos.filter(p=>p.media==="photo"),[photos]);
  const pending = useMemo(()=>pictures.filter(p => !p.digest),[pictures]);
  const {counts,extraBytes,copies,groups:duplicateGroups}=useMemo(()=>duplicateSummary(photos),[photos]);
  const matches=useMemo(()=>new Set(groups[person]),[groups,person]);
  const ranking=useMemo(()=>new Map((localRanking?.ids??[]).map((id,index)=>[id,index])),[localRanking]);
  const searchGroups=useMemo(()=>Object.fromEntries(Object.entries(personNames)
    .filter(([index,label])=>label.trim()&&groups[Number(index)])
    .map(([index,label])=>[label,groups[Number(index)]])),[groups,personNames]);
  const includes=(p:Photo,key:string)=>matchesCollection(p,key,counts,matches,now);
  const visible=useMemo(()=>{
    if(['collections','trash','incoming'].includes(filter))return [];
    const match=metadataMatcher(query,albums,now,searchGroups);
    const matching=photos.filter(p=>(filter==='local-ai'?!p.archived&&ranking.has(p.id):!filter&&query.trim()?!p.archived:matchesCollection(p,filter,counts,matches,now))&&match(p));
    if(filter==='local-ai')matching.sort((a,b)=>(ranking.get(a.id)??0)-(ranking.get(b.id)??0));
    else if(filter==='duplicates')matching.sort((a,b)=>(a.digest??'').localeCompare(b.digest??'')||a.name.localeCompare(b.name));
    else if(filter!=='recent')matching.sort((a,b)=>takenDate(b).getTime()-takenDate(a).getTime()||a.id.localeCompare(b.id));
    return matching;
  },[photos,albums,query,filter,counts,matches,now,searchGroups,ranking]);
  const sections=useMemo(()=>groupGallery(visible,now,filter,limit,grouping),[visible,now,filter,limit,grouping]);
  const ordered=useMemo(()=>visible.filter(p=>p.media==='photo'),[visible]);
  const suggestionNames=useMemo(()=>[...new Set([...albums.map(a=>a.name),...photos.flatMap(p=>p.camera?[p.camera]:[]),
    ...photos.map(p=>String(takenDate(p).getFullYear())),
    ...collections.filter(([key])=>photos.some(p=>p.labels.includes(key))).map(([,label])=>label)])].slice(0,30),[albums,photos]);
  const memoryCards=useMemo(()=>memories.map(([key,label])=>{
    const members=pictures.filter(p=>memoryMatches(p,key,now));
    return {key,label,members};
  }).filter(card=>card.members.length>0),[pictures,now]);
  useEffect(()=>{
    if(!sentinel.current||limit>=visible.length||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting))setLimit(old=>Math.min(old+galleryBatchSize,visible.length));
    },{rootMargin:'200px'});
    observer.observe(sentinel.current);
    return ()=>observer.disconnect();
  },[limit,visible.length]);
  useEffect(()=>{
    if(filter!=='trash')return;
    let current=true;
    request<typeof trash>('drive/trash').then(list=>{
      if(current){setTrash(list.filter(row=>row.kind==='file'&&/\.(jpe?g|png|webp|gif|mp4|m4v|webm|mov|avi|mkv|3gp)$/i.test(row.name)));setTrashError('');}
    }).catch(()=>{if(current)setTrashError('Unable to load Trash. Open Drive to retry.');});
    return ()=>{current=false;};
  },[filter]);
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
    setFilter(value);setLink('');setQuery('');setMessage('');setLimit(galleryBatchSize);setSelectionMode(false);setSelectedIds(new Set());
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
  function toggleSelection(id:string){
    setSelectedIds(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
  }
  async function trashItems(ids:string[]){
    if(!ids.length||!window.confirm('Move '+ids.length+' selected item'+(ids.length===1?'':'s')+' to Trash? You can restore from Trash.'))return;
    setSlideshow(false);setSelected('');
    await run(async()=>{
      const moved:string[]=[];
      for(const id of ids){try{await request('drive/items/'+id+'/trash','POST');moved.push(id);}catch{/* Report below. */}}
      setUndoIds(moved);setSelectedIds(new Set());setSelectionMode(false);
      setMessage(moved.length+' moved to Trash.'+(moved.length<ids.length?' '+(ids.length-moved.length)+' could not be moved.':''));
    });
  }
  async function undoTrash(){
    await run(async()=>{
      const failed:string[]=[];
      for(const id of undoIds){try{await request('drive/items/'+id+'/restore','POST');}catch{failed.push(id);}}
      setUndoIds(failed);
      setMessage((undoIds.length-failed.length)+' restored.'+(failed.length?' Some could not be restored. Check original locations in Drive.':''));
    });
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
      {filter!=='incoming' && filter!=='collections' && filter!=='trash' && <><input type="search" className="grow" aria-label="Search photos" placeholder="Search names, albums or dates" maxLength={200} list="photo-suggestions" value={query} onChange={e=>{setQuery(e.target.value);setLimit(galleryBatchSize);setSelectedIds(new Set());}}/>
      <datalist id="photo-suggestions">{suggestionNames.map(name=><option key={name} value={name}/>)}</datalist></>}
    </div>
    <div className="bb-collections">{[['','Timeline'],['collections','Collections'],['people','People'],['incoming','Shared with me'],['trash','Trash']].map(([value,label])=>
      <button key={value} disabled={busy} aria-pressed={value===filter} onClick={()=>choose(value)}>{label}</button>)}</div>
    {filter==='incoming' ? <Incoming/> : filter==='trash' ? <section className="grid gap-3">
      <h3>Photo &amp; video Trash</h3>
      <p>Items remain recoverable. For photos inside a trashed folder, restore the folder in Drive.</p>
      {trashError && <p role="alert">{trashError}</p>}
      {!trash.length&&!trashError&&<p>No individually trashed photos or videos.</p>}
      {trash.map(item=><div className="panel rounded-xl p-3 flex flex-wrap justify-between items-center gap-2" key={item.id}>
        <span className="break-all">{item.name}</span><button disabled={busy} onClick={()=>void run(async()=>{
          await request('drive/items/'+item.id+'/restore','POST');setTrash(old=>old.filter(row=>row.id!==item.id));setUndoIds(old=>old.filter(id=>id!==item.id));setMessage('Restored '+item.name);
        })}>Restore</button>
      </div>)}
      {status}
    </section> : <>
    {!filter&&!query&&!memoryHidden&&memoryCards.length>0&&<section aria-label="Memories">
      <div className="flex items-center justify-between gap-2"><h3>Memories</h3><button onClick={()=>setMemoryHidden(true)}>Hide for this visit</button></div>
      <div className="bb-shelves">{memoryCards.map(card=><button key={card.key} onClick={()=>choose('memory:'+card.key)}>
        <Thumbnail src={thumbnail(card.members[0].id)}/><b>{card.label}</b><small>{card.members.length}</small>
      </button>)}</div>
    </section>}
    {(filter==='collections'||!filter&&!query) && <div>
      <div className="flex items-center justify-between"><h3>Collections</h3><span>{pictures.length} photos</span></div>
      <div className="bb-shelves">{collections.map(([key,label,icon])=>{
        const list=photos.filter(p=>includes(p,key));
        const cover=list.find(p=>p.media==='photo' && key!=='archived');
        return <button key={key} disabled={busy} onClick={()=>choose(key)}>
          {cover && <Thumbnail src={thumbnail(cover.id)}/>}
          <span aria-hidden="true">{icon}</span><b>{label}</b><small>{list.length}</small>
        </button>;
      })}</div>
      {albums.length>0 && <><h3>My albums</h3><div className="bb-shelves">{albums.map(a=>{
        const members=pictures.filter(p=>p.albums.includes(a.id));
        return <button key={a.id} disabled={busy} onClick={()=>choose(a.id)}>
          {members.length>0 && <Thumbnail src={thumbnail(members[0].id)}/>}
          <span>{a.shared?'↗':'▧'}</span><b>{a.name}</b><small>{members.length}</small>
        </button>;
      })}</div></>}
    </div>}
    {(!filter||filter==='collections'||filter==='local-ai')&&<details className="panel rounded-xl p-3" open={filter==='local-ai'||undefined}>
      <summary>Offline AI search</summary>
      <p>Import the ranked results from BharatBox’s optional local model command. No external AI service is required. Results can be wrong.</p>
      <a className="underline" href="https://github.com/itspsr/bharatbox/tree/main/ai" target="_blank" rel="noreferrer">Generate a private ranking JSON</a>
      <label className="block">Import local ranking<input type="file" accept=".json,application/json" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';if(!file)return;
        try{
          if(file.size>1_000_000)throw new Error();
          const current=new Set(pictures.filter(p=>!p.archived).map(p=>p.id));
          const result=parseLocalRanking(await file.text(),current);
          setLocalRanking(result);choose('local-ai');
        }catch{setMessage('Choose a valid local ranking JSON under 1 MB.');}
      }}/></label>
      {localRanking&&<div className="bb-collections">
        <button onClick={()=>choose('local-ai')}>View ranking: {localRanking.query}</button>
        <button onClick={()=>{setLocalRanking(null);choose('collections');}}>Clear private ranking</button>
      </div>}
      {filter==='local-ai'&&localRanking&&<p>Query: {localRanking.query} · {visible.length} results still available</p>}
    </details>}
    {filter.startsWith('memory:')&&<div className="flex items-center gap-3"><button onClick={()=>choose('')}>← Timeline</button><strong>{memories.find(([key])=>'memory:'+key===filter)?.[1]}</strong>
      {ordered.length>0&&<button onClick={()=>{setSelected(ordered[0].id);setZoom(false);setSlideshow(true);}}>Play memory</button>}</div>}
    {filter==='archived'&&<p>Archived items are hidden from the timeline and discovery, not from Drive or albums and existing share links. This is not a locked folder.</p>}
    {filter==='large-videos'&&<p>Videos of at least 100 MiB. Download or preview originals before moving them to Trash.</p>}
    {filter==='older-screenshots'&&<p>Screenshots at least 90 days old, based on capture date or upload date when missing.</p>}
    {filter==='duplicates'&&<p>{duplicateGroups} exact-match groups. {copies} extra unarchived copies, estimated {sizeText(extraBytes)} of originals. Review each copy below. Moving to Trash does not immediately free storage.</p>}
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
          setPerson(0);setGroups(next);setPersonNames({});setMessage(next.length?'':'No repeated matches in this library.');
        } catch {setMessage('Choose a valid people.json under 4 MB.');}
      }}/>
      <div className="bb-collections">{groups.map((ids,i)=><button key={i} aria-pressed={person===i} onClick={()=>setPerson(i)}>
        {personNames[i]||'Group '+(i+1)} · {ids.length}</button>)}
        {!!groups.length && <button onClick={()=>{setGroups([]);setPerson(0);setPersonNames({});}}>Clear groups</button>}</div>
      {groups.length>0&&<label>Private group label (this visit only)<input value={personNames[person]??''} maxLength={80} onChange={e=>setPersonNames(old=>({...old,[person]:e.target.value}))}/></label>}
    </div>}
    <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
      <select aria-label="Photo collection" value={filter} onChange={e => choose(e.target.value)}>
        <option value="people">People</option><option value="">Timeline</option><option value="collections">Collections</option>
        {localRanking&&<option value="local-ai">Offline AI ranking</option>}
        {memories.map(([key,label])=><option key={key} value={'memory:'+key}>{label}</option>)}
        {collections.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        {albums.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
      </select>
      <button onClick={() => void run()}>Refresh</button>
      {filter!=='collections'&&<><button aria-pressed={selectionMode} onClick={()=>{setSelectionMode(!selectionMode);setSelectedIds(new Set());}}>{selectionMode?'Done selecting':'Select photos & videos'}</button>
        <label>Grid size <select value={gridSize} onChange={e=>setGridSize(e.target.value)}><option value="comfortable">Comfortable</option><option value="compact">Compact</option><option value="large">Large</option></select></label>
        {filter!=='duplicates'&&<label>Group by <select value={grouping} onChange={e=>{setGrouping(e.target.value);setLimit(galleryBatchSize);}}><option value="day">Day</option><option value="month">Month</option><option value="year">Year</option></select></label>}</>}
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
    {undoIds.length>0 && <div className="bb-collections"><button disabled={busy} onClick={()=>void undoTrash()}>Undo move to Trash ({undoIds.length})</button><button onClick={()=>setUndoIds([])}>Dismiss</button></div>}
    {selectionMode&&<div className="bb-collections" role="group" aria-label="Selected photos and videos">
      <strong>{selectedIds.size} selected</strong><button disabled={busy||selectedIds.size===0} onClick={()=>void trashItems([...selectedIds])}>Move selected to Trash</button>
      <button disabled={selectedIds.size===0} onClick={()=>setSelectedIds(new Set())}>Clear</button>
    </div>}
    {busy&&photos.length===0&&<div role="status" aria-label="Loading photo library" className="bb-mosaic">{Array.from({length:8},(_,i)=><span key={i} className="bb-photo-skeleton"/>)}</div>}
    {!busy && filter!=="collections" && !visible.length && <p>No items in this collection.</p>}
    {!pictures.length && !busy && <p>Upload JPEG, PNG, GIF or WebP files in Drive. Previews support up to 32 MiB and 50 megapixels.</p>}
    {Array.from(sections,([date,list])=><section key={date}>
      <h3>{filter==='duplicates'?'Exact match · '+(counts.get(date)??list.length)+' copies':date}</h3>
      <div className={'bb-mosaic bb-grid-'+gridSize} onKeyDown={e=>{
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
        {list.map(p=>p.media==="video" ? <button key={p.id} className="bb-asset" aria-pressed={selectionMode?selectedIds.has(p.id):undefined} onClick={()=>selectionMode?toggleSelection(p.id):setMovie(p)}><strong>{selectionMode?(selectedIds.has(p.id)?'✓ Selected':'○ Select'):'▶ Play video'}</strong><span>{p.name}</span></button> : p.media!=="photo" ? <a key={p.id} className="bb-asset" download href={"/api/drive/files/"+p.id}><strong>▤ Document</strong><span>{p.name}</span><small>Download ↓</small></a> : <button key={p.id} aria-label={p.name} title={p.name} aria-pressed={selectionMode?selectedIds.has(p.id):undefined} onClick={()=>{if(selectionMode)toggleSelection(p.id);else{setSelected(p.id);setZoom(false);}}}>
          <Thumbnail src={thumbnail(p.id)}/>
          {selectionMode&&<span className="bb-select-mark" aria-hidden="true">{selectedIds.has(p.id)?'✓':'○'}</span>}
          {filter==='duplicates'&&<span className="bb-copy-name">{p.name}</span>}
          {p.labels.includes("favourites") && <span className="bb-heart">♥</span>}
          {p.digest && Number(counts.get(p.digest))>1 && <small>{counts.get(p.digest)} copies</small>}
        </button>)}
      </div></section>)}
    {visible.length>limit&&<div ref={sentinel} className="flex items-center justify-center gap-3"><button onClick={()=>setLimit(old=>old+galleryBatchSize)}>Load more ({Math.min(visible.length,limit)} of {visible.length})</button></div>}
    {movie && <DriveDialog title={movie.name} onClose={()=>setMovie(null)} busy={false}>
      <video controls playsInline preload="metadata" style={{width:'100%',maxHeight:'65vh'}} src={'/api/drive/files/'+movie.id+'/video'}/>
      <div className="bb-collections">
        <a download href={'/api/drive/files/'+movie.id}>Download original</a>
        <button disabled={busy} onClick={()=>{const id=movie.id;setMovie(null);void trashItems([id]);}}>Move to Trash</button>
        <button disabled={busy} onClick={()=>void run(async()=>{await request('collections/'+movie.id+'/archived','PUT',{enabled:!movie.archived});setMovie(null);setMessage(movie.archived?'Removed from archive.':'Archived.');})}>{movie.archived?'Unarchive':'Archive'}</button>
      </div>
    </DriveDialog>}
    {active && sharing && <ShareDialog item={{...active,kind:'file',parent_id:null}} onClose={()=>setSharing(false)}/>}
    {active && !sharing && <DriveDialog title={active.name} onClose={() => {setSlideshow(false);setSelected('');}} busy={busy}>
      <div className="bb-viewer" onKeyDown={e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
      }}>
        <div className="bb-collections">
          {ordered.length>1 && <button aria-pressed={slideshow} onClick={()=>setSlideshow(!slideshow)}>{slideshow?'Pause slideshow':'Slideshow'}</button>}
          <button disabled={busy} onClick={()=>void trashItems([active.id])}>Move to Trash</button>
          <button disabled={busy} onClick={()=>{setSlideshow(false);void run(async()=>{
            await request('collections/'+active.id+'/archived','PUT',{enabled:!active.archived});
            setSelected('');setMessage(active.archived?'Removed from archive.':'Archived. Available under Archived or in Drive.');
          });}}>{active.archived?'Unarchive':'Archive'}</button>
          <button onClick={()=>step(-1)}>← Previous</button><button onClick={()=>step(1)}>Next →</button>
          <button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button>
          <button disabled={busy} aria-pressed={active.labels.includes('favourites')} onClick={()=>void run(()=>request('collections/'+active.id+'/favourites','PUT',{enabled:!active.labels.includes('favourites')}))}>{active.labels.includes('favourites')?'♥ Favourite':'♡ Favourite'}</button>
          <button disabled={busy} onClick={()=>setSharing(true)}>Share original</button>
          <a download href={'/api/drive/files/'+active.id}>Download</a>
        </div>
        <div className="bb-stage" onTouchStart={e=>{touchStart.current=e.touches.length===1?e.touches[0].clientX:null;}} onTouchEnd={e=>{
          if(touchStart.current!==null&&!zoom&&e.changedTouches.length===1){const delta=e.changedTouches[0].clientX-touchStart.current;if(Math.abs(delta)>75)step(delta>0?-1:1);}touchStart.current=null;
        }} onTouchCancel={()=>{touchStart.current=null;}}><Image unoptimized src={'/api/photos/'+active.id+'/image'} alt={active.name} width={960} height={960} className={zoom?'enlarged':''}/></div>
      </div>
      <p>{active.capturedAt ? 'Taken ' : 'Uploaded '}{new Date(active.capturedAt ?? active.uploadedAt).toLocaleString()}</p>
      {active.width && <p>{active.width} × {active.height} {active.camera}</p>}
      {/^[0-9]+$/.test(active.bytes)&&<p>{sizeText(BigInt(active.bytes))}{active.folders?.length?' · '+active.folders.join(' / '):''}</p>}
      {active.latitude !== null && active.longitude !== null && <a className="underline" rel="noreferrer" target="_blank"
        href={'https://www.openstreetmap.org/?mlat=' + active.latitude + '&mlon=' + active.longitude}>
        View on OpenStreetMap (shares coordinates)
      </a>}
      {status}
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
