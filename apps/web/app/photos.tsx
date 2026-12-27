'use client';

import {useWorkspaceText} from './workspace-language';
import Image from 'next/image';
import {VideoControls} from './video-controls';
import { memo,startTransition,useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Readers, Incoming, readPeople } from './photo-tools';
import { Thumbnail } from './file-preview';
import { ShareDialog } from './share-dialog';
import { request } from './api';
import {scrollWindowY,galleryStep,GalleryCatalogPool} from './gallery-render';
import {changePhoto,withoutPhotos,type PhotoChange} from './photo-optimistic';
import { DriveDialog } from './drive-dialog';

import { type Photo, type Album, photoCollections as collections,
  duplicateSummary, groupGallery, matchesCollection, metadataMatcher, memoryMatches, takenDate, parseLocalRanking } from './photo-library';

async function pages(signal?:AbortSignal,onFirst?:(photos:Photo[])=>void){
  const photos=new Map<string,Photo>();
  const pool=new GalleryCatalogPool();
  let next:string|null=null;
  do {
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    const response=await fetch('/api/collections?limit=500'+(next?'&after='+encodeURIComponent(next):''),{cache:'no-store',signal});
    if(!response.ok)throw new Error('Unable to load photos.');
    const page:{items:Photo[],next:string|null}=await response.json();
    const compact=page.items.map(photo=>pool.compact(photo));
    if(!next&&page.next&&onFirst&&!signal?.aborted)onFirst(compact);
    if(page.next && page.next===next) throw new Error('Gallery cursor did not advance');
    for(const photo of compact) photos.set(photo.id,photo);
    next=page.next;
  } while(next);
  return Array.from(photos.values());
}

async function library(signal?:AbortSignal,onFirst?:(photos:Photo[])=>void) {
  const [photos, albums] = await Promise.all([pages(signal,onFirst), request<Album[]>('albums')]);
  return { photos, albums };
}

const memories = [['on-this-day','On this day'],['one-year-ago','One year ago'],['monthly','This month']] as const;
const thumbnail = (id:string)=>'/api/photos/'+id+'/image?size=320';
function sizeText(bytes:bigint) {
  const mib=Number(bytes)/1048576;
  return mib>=1024 ? (mib/1024).toFixed(2)+' GiB' : mib>=1 ? mib.toFixed(1)+' MiB' : bytes.toLocaleString()+' B';
}

// The scroll track keeps the full height, but only nearby rows mount thumbnails.
// Recalculate on changes to the viewport, collection, grid density or header.
function GalleryWindow({sections,gridSize,render,timeline,restoreOffset,catalogLoading}:{
  sections:Map<string,Photo[]>;gridSize:string;timeline:boolean;restoreOffset:number;catalogLoading:boolean;
  render:(key:string,list:Photo[],columns:number,rowHeight:number)=>React.ReactNode;
}){
  const root=useRef<HTMLDivElement>(null);
  const restored=useRef(false);
  const [viewport,setViewport]=useState({width:0,height:0,y:0});
  useEffect(()=>{
    const node=root.current;
    if(!node)return;
    let frame=0,absoluteTop=0;
    let measured={width:0,height:0,y:Number.NaN};
    const publish=(width:number,height:number,scrolling=false)=>{
      const y=scrollWindowY(window.scrollY-absoluteTop,galleryStep(height));
      if(measured.width===width&&measured.height===height&&measured.y===y)return;
      const adjacent=scrolling&&Math.abs(measured.y-y)<=height*1.5;
      const next={width,height,y};measured=next;
      if(adjacent)startTransition(()=>setViewport(next));else setViewport(next);
    };
    const measure=()=>{
      frame=0;
      const rect=node.getBoundingClientRect();
      absoluteTop=window.scrollY+rect.top;
      publish(Math.floor(rect.width),window.innerHeight);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    // The window moves lazily in large steps. Scrolling no longer performs a
    // forced layout read or React state update on each frame.
    const scroll=()=>publish(measured.width,measured.height,true);
    const observer=new ResizeObserver(schedule);
    observer.observe(node);
    if(node.parentElement)observer.observe(node.parentElement);
    window.addEventListener('scroll',scroll,{passive:true});
    window.addEventListener('resize',schedule);
    measure();
    return ()=>{
      observer.disconnect();
      window.removeEventListener('scroll',scroll);
      window.removeEventListener('resize',schedule);
      cancelAnimationFrame(frame);
    };
  },[sections]);
  const {width,height,y}=viewport;
  const minWidth=gridSize==='compact'?120:gridSize==='large'?288:width<=600?Math.min(192,(width-5)/2):192;
  const columns=Math.max(1,Math.floor((width+5)/(minWidth+5)));
  const rowHeight=Math.max(88,Math.ceil(((width+5)/columns-5)/1.18));
  const stride=rowHeight+5;
  const layout=useMemo(()=>{
    let total=0;
    const groups=[];
    for(const [key,list] of sections){
      const top=total;
      total+=48+Math.ceil(list.length/columns)*stride;
      groups.push({top,key,list,bottom:total});
    }
    return {groups,total};
  },[sections,columns,stride]);
  useEffect(()=>{
    const node=root.current;
    if(restored.current||!node||!width||!layout.total||catalogLoading)return;
    restored.current=true;
    if(!timeline||restoreOffset<=0)return;
    const offset=Math.min(restoreOffset,Math.max(0,layout.total-height));
    window.scrollTo(0,window.scrollY+node.getBoundingClientRect().top+offset);
  },[layout.total,width,height,timeline,restoreOffset,catalogLoading]);
  const start=Math.max(0,y-stride);
  const end=Math.max(0,y)+height+stride+galleryStep(height);
  const mounted=[];
  // Binary search also bounds work for thousands of one-photo days.
  let first=0,last=layout.groups.length;
  while(first<last){
    const mid=(first+last)>>>1;
    if(layout.groups[mid].bottom<=start)first=mid+1;else last=mid;
  }
  for(let i=first;i<layout.groups.length;i++){
    const {key,list,top}=layout.groups[i];
    if(top>end)break;
    const offset=Math.max(0,Math.floor((start-top-48)/stride));
    const count=Math.max(1,Math.ceil((end-top)/stride)-offset);
    mounted.push(<section key={key} style={{top:top+offset*stride}}>
      {render(key,list.slice(offset*columns,(offset+count)*columns),columns,rowHeight)}
    </section>);
  }
  return <div className="bb-gallery-window" ref={root} style={{height:layout.total}} data-photo-timeline={timeline} data-gallery-complete={!catalogLoading}>
    {width>0&&mounted}
  </div>;
}

const GalleryTile=memo(function GalleryTile({photo,selectionMode,selected,duplicates,copies,activate}:{
  photo:Photo;selectionMode:boolean;selected:boolean;duplicates:boolean;copies:number;activate:(photo:Photo)=>void;
}){
  if(photo.media==='video')return <button className="bb-asset" aria-pressed={selectionMode?selected:undefined} onClick={()=>activate(photo)}><strong>{selectionMode?(selected?'✓ Selected':'○ Select'):'▶ Play video'}</strong><span>{photo.name}</span></button>;
  if(photo.media!=='photo')return <a className="bb-asset" download href={'/api/drive/files/'+photo.id}><strong>▤ Document</strong><span>{photo.name}</span><small>Download ↓</small></a>;
  return <button aria-label={photo.name} title={photo.name} aria-pressed={selectionMode?selected:undefined} onClick={()=>activate(photo)}>
    <Thumbnail src={thumbnail(photo.id)} blurhash={photo.blurhash} color={photo.color}/>
    {selectionMode&&<span className="bb-select-mark" aria-hidden="true">{selected?'✓':'○'}</span>}
    {duplicates&&<span className="bb-copy-name">{photo.name}</span>}
    {photo.labels.includes('favourites')&&<span className="bb-heart">♥</span>}
    {copies>1&&<small>{copies} copies</small>}
  </button>;
});

export function Photos({restoreOffset=0}:{restoreOffset?:number}) {
  const tr=useWorkspaceText();
  const [{ photos, albums }, setLibrary] = useState<{ photos: Photo[]; albums: Album[] }>({ photos: [], albums: [] });
  const [busy, setBusy] = useState(true);
  const [catalogLoading,setCatalogLoading]=useState(true);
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
  const [groups,setGroups]=useState<string[][]>([]);
  const [person,setPerson]=useState(0);
  const [days,setDays]=useState(7);
  const [sharing,setSharing]=useState(false);
  const [zoom,setZoom]=useState(false);
  const [selectionMode,setSelectionMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState<Set<string>>(new Set());
  const [undoIds,setUndoIds]=useState<string[]>([]);
  const [undoPhoto,setUndoPhoto]=useState<PhotoChange>();
  const pendingMutation=useRef(false);
  const [memoryHidden,setMemoryHidden]=useState(false);
  const [personNames,setPersonNames]=useState<Record<number,string>>({});
  const [localRanking,setLocalRanking]=useState<{query:string;ids:string[]}|null>(null);
  const [gridSize,setGridSize]=useState('comfortable');
  const [grouping,setGrouping]=useState('day');
  const [trash,setTrash]=useState<{id:string;name:string;kind:string;bytes:string}[]>([]);
  const [trashError,setTrashError]=useState('');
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
    else if(filter!=='recent'){
      const times=new Map(matching.map(photo=>[photo.id,Date.parse(photo.capturedAt??photo.uploadedAt)]));
      matching.sort((a,b)=>(times.get(b.id)??0)-(times.get(a.id)??0)||a.id.localeCompare(b.id));
    }
    return matching;
  },[photos,albums,query,filter,counts,matches,now,searchGroups,ranking]);
  const sections=useMemo(()=>groupGallery(visible,now,filter,visible.length,grouping),[visible,now,filter,grouping]);
  const ordered=useMemo(()=>visible.filter(p=>p.media==='photo'),[visible]);
  const suggestionNames=useMemo(()=>[...new Set([...albums.map(a=>a.name),...photos.flatMap(p=>p.camera?[p.camera]:[]),
    ...photos.map(p=>String(takenDate(p).getFullYear())),
    ...collections.filter(([key])=>photos.some(p=>p.labels.includes(key))).map(([,label])=>label)])].slice(0,30),[albums,photos]);
  const memoryCards=useMemo(()=>memories.map(([key,label])=>{
    const members=pictures.filter(p=>memoryMatches(p,key,now));
    return {key,label,members};
  }).filter(card=>card.members.length>0),[pictures,now]);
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
    setFilter(value);setLink('');setQuery('');setMessage('');setSelectionMode(false);setSelectedIds(new Set());
  }
  useEffect(() => {
    const controller=new AbortController();
    // Show a recent preview while subsequent catalog pages arrive. A restored
    // scroll offset waits for the full track so it cannot jump to a shorter one.
    library(controller.signal,restoreOffset>0?undefined:photos=>setLibrary(current=>({...current,photos})))
      .then(data => { if (!controller.signal.aborted) setLibrary(data); })
      .catch(() => { if (!controller.signal.aborted) {setLibrary({photos:[],albums:[]});setMessage('Unable to load photos.');} })
      .finally(() => { if (!controller.signal.aborted) {setBusy(false);setCatalogLoading(false);} });
    return () => controller.abort();
  }, [restoreOffset]);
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
  const toggleSelection=useCallback((id:string)=>{
    setSelectedIds(old=>{const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;});
  },[]);
  const activateTile=useCallback((photo:Photo)=>{
    if(selectionMode)toggleSelection(photo.id);
    else if(photo.media==='video')setMovie(photo);
    else {setSelected(photo.id);setZoom(false);}
  },[selectionMode,toggleSelection]);
  async function optimistic(change:PhotoChange,isUndo=false){
    if(busy||pendingMutation.current)return;
    pendingMutation.current=true;setBusy(true);setMessage('');
    const before=photos;
    setLibrary(current=>({...current,photos:changePhoto(current.photos,change)}));
    try{
      if(change.kind==='favourite')await request('collections/'+change.id+'/favourites','PUT',{enabled:change.enabled});
      else await request('albums/'+change.key+'/photos/'+change.id,change.enabled?'PUT':'DELETE');
      setUndoPhoto(isUndo?undefined:{...change,enabled:!change.enabled});
      setMessage(isUndo?'Change undone.':'Photo updated.');
    }catch{
      setLibrary(current=>({...current,photos:before}));
      setMessage('Photo change could not be confirmed. Previous view restored; refresh to check server state.');
    }finally{pendingMutation.current=false;setBusy(false);}
  }
  async function trashItems(ids:string[]){
    if(busy||pendingMutation.current||!ids.length||!window.confirm('Move '+ids.length+' selected item'+(ids.length===1?'':'s')+' to Trash? You can restore from Trash.'))return;
    pendingMutation.current=true;setBusy(true);setMessage('');setSlideshow(false);setSelected('');
    const before=photos;
    setLibrary(current=>({...current,photos:withoutPhotos(current.photos,ids)}));
    const moved:string[]=[];
    try{
      for(const id of ids){try{await request('drive/items/'+id+'/trash','POST');moved.push(id);}catch{/* Report below. */}}
      setLibrary(current=>({...current,photos:withoutPhotos(before,moved)}));
      setUndoIds(moved);setSelectedIds(new Set());setSelectionMode(false);
      setMessage(moved.length+' moved to Trash.'+(moved.length<ids.length?' '+(ids.length-moved.length)+' could not be confirmed; previous view restored for these items.':''));
    }finally{pendingMutation.current=false;setBusy(false);}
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
  return <section className="bb-photos grid gap-4" aria-label={tr("Photos")}>
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-2xl font-semibold">{tr("Photos")}</h2>
      {filter!=='incoming' && filter!=='collections' && filter!=='trash' && <><input type="search" className="grow" aria-label={tr("Search photos")} placeholder={tr("Search names, albums or dates")} maxLength={200} list="photo-suggestions" value={query} onChange={e=>{setQuery(e.target.value);setSelectedIds(new Set());}}/>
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
        })}>{tr("Restore")}</button>
      </div>)}
      {status}
    </section> : <>
    {!filter&&!query&&!memoryHidden&&memoryCards.length>0&&<section aria-label={tr("Memories")}>
      <div className="flex items-center justify-between gap-2"><h3>{tr("Memories")}</h3><button onClick={()=>setMemoryHidden(true)}>{tr("Hide for this visit")}</button></div>
      <div className="bb-shelves">{memoryCards.map(card=><button key={card.key} onClick={()=>choose('memory:'+card.key)}>
        <Thumbnail src={thumbnail(card.members[0].id)}/><b>{card.label}</b><small>{card.members.length}</small>
      </button>)}</div>
    </section>}
    {(filter==='collections'||!filter&&!query) && <div>
      <div className="flex items-center justify-between"><h3>{tr("Collections")}</h3><span>{pictures.length} photos</span></div>
      <div className="bb-shelves">{collections.map(([key,label,icon])=>{
        const list=photos.filter(p=>includes(p,key));
        const cover=list.find(p=>p.media==='photo' && key!=='archived');
        return <button key={key} disabled={busy} onClick={()=>choose(key)}>
          {cover && <Thumbnail src={'/api/photos/'+cover.id+'/image?size=320'} blurhash={cover.blurhash} color={cover.color}/>}
          <span aria-hidden="true">{icon}</span><b>{label}</b><small>{list.length}</small>
        </button>;
      })}</div>
      {albums.length>0 && <><h3>{tr("My albums")}</h3><div className="bb-shelves">{albums.map(a=>{
        const members=pictures.filter(p=>p.albums.includes(a.id));
        return <button key={a.id} disabled={busy} onClick={()=>choose(a.id)}>
          {members.length>0 && <Thumbnail src={thumbnail(members[0].id)}/>}
          <span>{a.shared?'↗':'▧'}</span><b>{a.name}</b><small>{members.length}</small>
        </button>;
      })}</div></>}
    </div>}
    {(!filter||filter==='collections'||filter==='local-ai')&&<details className="panel rounded-xl p-3" open={filter==='local-ai'||undefined}>
      <summary>{tr("Offline AI search")}</summary>
      <p>Import the ranked results from BharatBox’s optional local model command. No external AI service is required. Results can be wrong.</p>
      <a className="underline" href="https://github.com/itspsr/bharatbox/tree/main/ai" target="_blank" rel="noreferrer">Generate a private ranking JSON</a>
      <label className="block">{tr("Import local ranking")}<input type="file" accept=".json,application/json" onChange={async e=>{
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
        <button onClick={()=>{setLocalRanking(null);choose('collections');}}>{tr("Clear private ranking")}</button>
      </div>}
      {filter==='local-ai'&&localRanking&&<p>Query: {localRanking.query} · {visible.length} results still available</p>}
    </details>}
    {filter.startsWith('memory:')&&<div className="flex items-center gap-3"><button onClick={()=>choose('')}>← Timeline</button><strong>{memories.find(([key])=>'memory:'+key===filter)?.[1]}</strong>
      {ordered.length>0&&<button onClick={()=>{setSelected(ordered[0].id);setZoom(false);setSlideshow(true);}}>{tr("Play memory")}</button>}</div>}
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
      <input aria-label={tr("Import face groups")} type="file" accept=".json" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value='';
        if(!file)return;
        try{
          const next=await readPeople(file,new Set(pictures.map(p=>p.id)));
          setPerson(0);setGroups(next);setPersonNames({});setMessage(next.length?'':'No repeated matches in this library.');
        } catch {setMessage('Choose a valid people.json under 4 MB.');}
      }}/>
      <div className="bb-collections">{groups.map((ids,i)=><button key={i} aria-pressed={person===i} onClick={()=>setPerson(i)}>
        {personNames[i]||'Group '+(i+1)} · {ids.length}</button>)}
        {!!groups.length && <button onClick={()=>{setGroups([]);setPerson(0);setPersonNames({});}}>{tr("Clear groups")}</button>}</div>
      {groups.length>0&&<label>Private group label (this visit only)<input value={personNames[person]??''} maxLength={80} onChange={e=>setPersonNames(old=>({...old,[person]:e.target.value}))}/></label>}
    </div>}
    <fieldset disabled={busy} className="flex flex-wrap items-center gap-2">
      <select aria-label={tr("Photo collection")} value={filter} onChange={e => choose(e.target.value)}>
        <option value="people">{tr("People")}</option><option value="">{tr("Timeline")}</option><option value="collections">{tr("Collections")}</option>
        {localRanking&&<option value="local-ai">{tr("Offline AI ranking")}</option>}
        {memories.map(([key,label])=><option key={key} value={'memory:'+key}>{label}</option>)}
        {collections.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        {albums.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
      </select>
      <button onClick={() => void run()}>{tr("Refresh")}</button>
      {filter!=='collections'&&<><button aria-pressed={selectionMode} onClick={()=>{setSelectionMode(!selectionMode);setSelectedIds(new Set());}}>{selectionMode?'Done selecting':'Select photos & videos'}</button>
        <label>{tr("Grid size")} <select value={gridSize} onChange={e=>setGridSize(e.target.value)}><option value="comfortable">{tr("Comfortable")}</option><option value="compact">{tr("Compact")}</option><option value="large">{tr("Large")}</option></select></label>
        {filter!=='duplicates'&&<label>{tr("Group by")} <select value={grouping} onChange={e=>{setGrouping(e.target.value);}}><option value="day">{tr("Day")}</option><option value="month">{tr("Month")}</option><option value="year">{tr("Year")}</option></select></label>}</>}
      {pending.length > 0 && <button className="primary" onClick={() => void run(scan)}>Index {pending.length} photos</button>}
    </fieldset>
    <details className="bb-new"><summary>{tr("New album")}</summary>
    <form className="flex flex-wrap gap-2" onSubmit={e => {
      e.preventDefault();
      void run(async () => {
        const a = await request<Album>('albums','POST',{ name });
        choose(a.id); setName('');
      });
    }}>
      <input required maxLength={120} aria-label={tr("New album name")} placeholder={tr("Album name")} value={name} onChange={e => setName(e.target.value)} />
      <button disabled={busy || !name.trim()}>{tr("Create album")}</button>
    </form></details>
    {album && <fieldset className="panel grid gap-2 rounded-xl p-4" disabled={busy}>
      <Readers key={album.id} id={album.id}/>
      <p>Open a photo on the timeline to add it. Anyone with the link can see previews of current and future album contents, including updated file versions.</p>
      <div className="flex flex-wrap gap-2">
        <label>{tr("Expire after")} <select value={days} onChange={e=>setDays(Number(e.target.value))}>{[1,7,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></label>
        <button onClick={() => void run(async () => {
          const result = await request<{token:string}>('albums/' + album.id + '/share','POST',{days});
          setLink(location.origin + '/album#' + result.token);
        })}>{album.shared ? 'Replace share link' : 'Create share link'}</button>
        {album.shared && <button onClick={() => void run(async () => {
          await request('albums/' + album.id + '/share','DELETE'); setLink('');
        })}>{tr("Revoke link")}</button>}
        <button onClick={() => {
          if (confirm('Delete this album and revoke its link? Files stay in Drive.')) void run(async () => {
            await request('albums/' + album.id,'DELETE'); setFilter(''); setLink('');
          });
        }}>{tr("Delete album")}</button>
      </div>
      {album.shared && album.expiresAt && <p>Expires {new Date(album.expiresAt).toLocaleString()}</p>}
      {link && <label><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> Show Powered by BharatBox on the copied link</label>}
      {link && <button onClick={async()=>{try{await navigator.clipboard.writeText(credit ? link.replace('/album#', '/album?credit=1#') : link);setMessage('Copied link.');}catch{setMessage('Select the link and copy manually.');}}}>{tr("Copy link")}</button>}
      {link && <input aria-label={tr("Album share link")} readOnly value={credit ? link.replace('/album#', '/album?credit=1#') : link} onFocus={e => e.currentTarget.select()} />}
    </fieldset>}
    {status}
    {jobs&&<details className="panel rounded-xl p-3"><summary>Photo processing · {jobs.counts.ready??0} ready</summary>
      <p>{jobs.counts.queued??0} queued · {jobs.counts.running??0} processing · {jobs.counts.failed??0} failed</p>
      <button onClick={()=>void request<{queued:number}>('photos/jobs/backfill','POST').then(r=>{setMessage(r.queued+' older photos queued');void loadJobs()}).catch(()=>setMessage('Could not queue older photos.'))}>Process older photos (up to 100)</button>
      <button onClick={()=>void request('photos/jobs/pause','PUT',{paused:!jobs.paused}).then(loadJobs).catch(()=>setMessage('Could not change processing preference.'))}>{jobs.paused?'Resume older photos':'Pause older photos'}</button>
    </details>}
    {undoPhoto&&!active&&!movie&&<div className="bb-collections"><button disabled={busy} onClick={()=>void optimistic(undoPhoto,true)}>{tr("Undo photo change")}</button><button onClick={()=>setUndoPhoto(undefined)}>{tr("Dismiss")}</button></div>}
    {undoIds.length>0 && <div className="bb-collections"><button disabled={busy} onClick={()=>void undoTrash()}>Undo move to Trash ({undoIds.length})</button><button onClick={()=>setUndoIds([])}>{tr("Dismiss")}</button></div>}
    {selectionMode&&<div className="bb-collections" role="group" aria-label={tr("Selected photos and videos")}>
      <strong>{selectedIds.size} selected</strong><button disabled={busy||selectedIds.size===0} onClick={()=>void trashItems([...selectedIds])}>{tr("Move selected to Trash")}</button>
      <button disabled={selectedIds.size===0} onClick={()=>setSelectedIds(new Set())}>{tr("Clear")}</button>
    </div>}
    {catalogLoading&&photos.length>0&&<p role="status">Loading the remaining photo catalog…</p>}
    {busy&&photos.length===0&&<div role="status" aria-label={tr("Loading photo library")} className="bb-mosaic">{Array.from({length:8},(_,i)=><span key={i} className="bb-photo-skeleton"/>)}</div>}
    {!busy && filter!=="collections" && !visible.length && <p>No items in this collection.</p>}
    {!pictures.length && !busy && <p>Upload JPEG, PNG, GIF or WebP files in Drive. Previews support up to 32 MiB and 50 megapixels.</p>}
    <GalleryWindow sections={sections} catalogLoading={catalogLoading} gridSize={gridSize} timeline={!filter&&!query&&gridSize==='comfortable'&&grouping==='day'} restoreOffset={restoreOffset} render={(date,list,columns,rowHeight)=> <>
      <h3>{filter==='duplicates'?'Exact match · '+(counts.get(date)??list.length)+' copies':date}</h3>
      <div className={'bb-mosaic bb-grid-'+gridSize}
        style={{gridTemplateColumns:'repeat('+columns+',minmax(0,1fr))',gridAutoRows:rowHeight}}
        onKeyDown={e=>{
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
        {list.map(p=><GalleryTile key={p.id} photo={p} selectionMode={selectionMode} selected={selectedIds.has(p.id)}
          duplicates={filter==='duplicates'} copies={p.digest?Number(counts.get(p.digest)??0):0} activate={activateTile}/>)}
      </div></>}/>
    {movie && <DriveDialog title={movie.name} onClose={()=>setMovie(null)} busy={false}>
      <VideoControls key={movie.id} id={movie.id}/>
      <div className="bb-collections">
        <a download href={'/api/drive/files/'+movie.id}>{tr("Download original")}</a>
        <button disabled={busy} onClick={()=>{const id=movie.id;setMovie(null);void trashItems([id]);}}>{tr("Move to Trash")}</button>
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
          <button disabled={busy} onClick={()=>void trashItems([active.id])}>{tr("Move to Trash")}</button>
          <button disabled={busy} onClick={()=>{setSlideshow(false);void run(async()=>{
            await request('collections/'+active.id+'/archived','PUT',{enabled:!active.archived});
            setSelected('');setMessage(active.archived?'Removed from archive.':'Archived. Available under Archived or in Drive.');
          });}}>{active.archived?'Unarchive':'Archive'}</button>
          <button onClick={()=>step(-1)}>← Previous</button><button onClick={()=>step(1)}>Next →</button>
          <button onClick={()=>setZoom(!zoom)}>{zoom?'Fit':'Zoom'}</button>
          <button disabled={busy} aria-pressed={active.labels.includes('favourites')} onClick={()=>void optimistic({id:active.id,kind:'favourite',key:'favourites',enabled:!active.labels.includes('favourites')})}>{active.labels.includes('favourites')?'♥ Favourite':'♡ Favourite'}</button>
          <button disabled={busy} onClick={()=>setSharing(true)}>{tr("Share original")}</button>
          <a download href={'/api/drive/files/'+active.id}>{tr("Download")}</a>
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
      {undoPhoto&&<div className="bb-collections"><button disabled={busy} onClick={()=>void optimistic(undoPhoto,true)}>{tr("Undo photo change")}</button><button onClick={()=>setUndoPhoto(undefined)}>{tr("Dismiss")}</button></div>}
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
            void optimistic({id:active.id,kind:'album',key:a.id,enabled:e.target.checked});
          }} />{a.name}{a.shared && ' (shared)'}
        </label>)}
      </fieldset>
    </DriveDialog>}
    </>}
  </section>;
}
