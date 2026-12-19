'use client';
import {useEffect, useState} from 'react';
import {searchItems, type Item} from './drive-model';
import {PreviewDialog} from './file-preview';

export function Study(){
  const [files,setFiles]=useState<Item[]>();
  const [item,choose]=useState<Item>();
  const [error,setError]=useState(false);
  useEffect(()=>{
    let current=true;
    searchItems('.pdf').then(data=>{
      if(current)setFiles(data.items.filter(x=>x.kind==='file' && /\.pdf$/i.test(x.name)));
    }).catch(()=>{if(current)setError(true)});
    return ()=>{current=false};
  },[]);
  return <section className="panel mb-4 rounded-2xl p-6">
    <h2 className="text-2xl font-semibold">Study Hub · Beta</h2>
    <p>UPSC · NEET · JEE — PDFs, notes aur reminders ek jagah.</p>
    <h3 className="mt-4 font-semibold">PDFs · First page of Drive results</h3>
    {error?<p role="alert">Could not load PDFs.</p>:!files?<p>Loading…</p>:!files.length?<p>Add a PDF to Drive to begin.</p>:
    <div className="flex flex-wrap gap-3">{files.map(file=><button className="rounded-xl border p-3 break-all" key={file.id} onClick={()=>choose(file)}>{file.name}</button>)}</div>}
    {files&&item&&<PreviewDialog item={item} files={files} change={choose} onClose={()=>choose(undefined)}/>}
  </section>;
}
