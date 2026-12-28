'use client';
import {useWorkspaceText} from './workspace-language';

import { useEffect, useState } from 'react';
import { request } from './api';
import { Thumbnail } from './file-preview';
import { DriveDialog } from './drive-dialog';

type Reader = { id:string; email:string };
type Received = Reader & { name:string; ids:string[] };

export function Readers({ id }: {id:string}) {
  const tr=useWorkspaceText();
  const endpoint = 'albums/'+id+'/readers';
  const [readers,setReaders] = useState<Reader[]>([]);
  const [email,setEmail] = useState('');
  const [notice,setNotice] = useState('');
  const [saving,setSaving] = useState(false);
  useEffect(()=>{
    let current=true;
    request<Reader[]>(endpoint).then(list=>{if(current) setReaders(list);})
      .catch(()=>{if(current) setNotice('Could not load partners.');});
    return ()=>{current=false;};
  },[endpoint]);
  async function update(reader?:string){
    setSaving(true);
    try {
      if(reader) await request(endpoint+'/'+reader,'DELETE');
      else await request(endpoint,'POST',{email});
      const list=await request<Reader[]>(endpoint);
      setReaders(list);
      setNotice(reader ? 'Partner removed.' : list.some(r=>r.email===email.trim().toLowerCase()) ?
        'Album available in Shared with me.' : 'Check the account address on this server.');
      setEmail('');
    } catch { setNotice('Could not confirm access. Refresh to check.'); }
    finally {setSaving(false);}
  }
  return <details><summary>{tr("Partners ·")}{" "}{readers.length}</summary>
    <p>{tr("Accounts on this server can view current and future previews. They will see your email.")}</p>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void update();}}>
      <input type="email" required aria-label={tr("Partner email")} placeholder={tr("Partner email")} value={email} onChange={e=>setEmail(e.target.value)}/>
      <button disabled={saving}>{tr("Add partner")}</button>
    </form>
    {readers.map(r=><p key={r.id} className="break-all">{r.email} <button disabled={saving} onClick={()=>void update(r.id)}>{tr("Remove")}</button></p>)}
    <p role="status">{notice}</p>
  </details>;
}

export function Incoming(){
  const tr=useWorkspaceText();
  const [albums,setAlbums]=useState<Received[]>();
  const [error,setError]=useState(false);
  const [src,setSrc]=useState('');
  useEffect(()=>{
    let current=true;
    request<Received[]>('incoming').then(list=>{if(current) setAlbums(list);}).catch(()=>{if(current) setError(true);});
    return ()=>{current=false;};
  },[]);
  if (!albums) return <p>{error?'Could not load shared albums.':'Loading…'}</p>;
  return <section>{!albums.length && <p>{tr("No albums shared with you yet.")}</p>}
    {albums.map(a=><article key={a.id}><h3 className="break-all">{a.name} · {a.email}</h3>
      <div className="bb-mosaic">{a.ids.map((id,i)=>{
        const url='/api/incoming/'+a.id+'/'+id;
        return <button key={id} aria-label={'View photo '+(i+1)} onClick={()=>setSrc(url)}><Thumbnail src={url}/></button>;
      })}</div></article>)}
    {src && <DriveDialog title={tr("Shared preview")} onClose={()=>setSrc('')}><Thumbnail src={src}/></DriveDialog>}
  </section>;
}

export async function readPeople(file:File, ids:Set<string>){
  if(file.size>4_000_000) throw new Error('File too large');
  const data:unknown=JSON.parse(await file.text());
  if(!data || typeof data!=='object' || !('groups' in data) || !Array.isArray(data.groups)) throw new Error('Invalid groups');
  return data.groups.map((group:unknown)=>{
    if(!Array.isArray(group)) throw new Error('Invalid group');
    return [...new Set(group.filter((v):v is string=>typeof v==='string' && ids.has(v)))];
  }).filter(group=>group.length>1);
}
