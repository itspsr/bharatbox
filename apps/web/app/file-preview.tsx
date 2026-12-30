'use client';
import {bookmarkPage,pdfSource} from './pdf-page';
import {useWorkspaceText} from './workspace-language';

import Image from 'next/image';
import { memo,useEffect, useRef, useState } from 'react';
import {PlaceholderCache,placeholderEdge,placeholderLimit} from './gallery-render';
import { DriveDialog } from './drive-dialog';
import { driveFilePath, type Item } from './drive-model';

const supportedImages = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
type Preview = { kind: 'text'; text: string } | { kind: 'image'; source: string } | { kind: 'notice'; message: string };

export function FilePreview({ endpoint, name }: { endpoint: string; name: string }) {
  const tr=useWorkspaceText();
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    const controller = new AbortController();
    let allocatedUrl: string | undefined;
    async function load() {
      const response = await fetch('/api/' + endpoint, { cache: 'no-store', signal: controller.signal });
      if (response.status === 415) {
        setPreview({ kind: 'notice', message: 'Preview unavailable for this file. Download it to open it.' });
        return;
      }
      if (!response.ok) throw new Error('Could not load the preview.');
      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
      if (type === 'application/json') {
        const data = await response.json();
        if (typeof data?.text !== 'string') throw new Error('Could not load the preview.');
        if (!controller.signal.aborted) setPreview({ kind: 'text', text: data.text });
      } else if (supportedImages.has(type)) {
        const image = await response.blob();
        if (controller.signal.aborted) return;
        allocatedUrl = URL.createObjectURL(image);
        setPreview({ kind: 'image', source: allocatedUrl });
      } else {
        throw new Error('Could not load the preview.');
      }
    }
    void load().catch(failure => {
      if (!controller.signal.aborted) setPreview({ kind: 'notice', message: failure.message });
    });
    return () => {
      controller.abort();
      if (allocatedUrl) URL.revokeObjectURL(allocatedUrl);
    };
  }, [endpoint]);

  if (!preview) return <p role="status">{tr("Loading preview…")}</p>;
  if (preview.kind === 'notice') return <p role="status">{preview.message}</p>;
  if (preview.kind === 'text') return <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg border p-3 text-sm">{preview.text}</pre>;
  return <Image unoptimized src={preview.source} alt={'Preview of ' + name} width={800} height={600}
    className="mx-auto h-auto max-h-96 max-w-full object-contain" />;
}

export function isPicture(item: Item) {
  return item.kind === 'file' && /\.(jpe?g|png|webp|gif)$/i.test(item.name) && Number(item.bytes) <= 33554432;
}

const placeholders=new PlaceholderCache();
const placeholderUrls=new Map<string,string>();
function placeholderUrl(hash:string){
  const existing=placeholderUrls.get(hash);
  if(existing){placeholderUrls.delete(hash);placeholderUrls.set(hash,existing);return existing;}
  const pixels=placeholders.get(hash);
  if(!pixels)return '';
  const canvas=document.createElement('canvas');canvas.width=canvas.height=placeholderEdge;
  const context=canvas.getContext('2d');
  if(!context)return '';
  context.putImageData(new ImageData(pixels,placeholderEdge,placeholderEdge),0,0);
  const url=canvas.toDataURL('image/png');
  placeholderUrls.set(hash,url);
  if(placeholderUrls.size>placeholderLimit)placeholderUrls.delete(placeholderUrls.keys().next().value!);
  return url;
}
export const Thumbnail=memo(function Thumbnail({ src, blurhash, color }: { src: string; blurhash?:string|null; color?:string|null }) {
  const tr=useWorkspaceText();
  const [failed,setFailed] = useState(false);
  const background=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const node=background.current;
    if(!node)return;
    if(!blurhash){node.style.backgroundImage='none';return;}
    const apply=()=>{const url=placeholderUrl(blurhash);node.style.backgroundImage=url?'url("'+url+'")':'none';};
    // Repeated hashes are cheap; defer new CPU-heavy canvas work until idle.
    if(placeholderUrls.has(blurhash)||!window.requestIdleCallback){apply();return;}
    const job=window.requestIdleCallback(apply,{timeout:120});
    return ()=>window.cancelIdleCallback(job);
  },[blurhash]);
  if(failed)return <span className="block p-3 text-xs">{tr("Preview unavailable")}</span>;
  // Next image optimization is deliberately bypassed for authenticated, already resized WebP.
  // eslint-disable-next-line @next/next/no-img-element
  const image=<img src={src} alt="" width={480} height={360} loading="lazy" decoding="async"
    onLoad={event=>{const parent=event.currentTarget.parentElement;if(parent?.classList.contains('bb-progressive'))parent.dataset.loaded='true';}} onError={()=>setFailed(true)}/>;
  if(!blurhash&&!color)return image;
  return <span ref={background} className="bb-progressive" data-loaded={false} data-blurhash={!!blurhash} style={{backgroundColor:color&&/^#[0-9a-f]{6}$/i.test(color)?color:undefined}}>
    {image}
  </span>;
});

function PDF({endpoint}:{endpoint:string}){
  const tr=useWorkspaceText();
  const [url,setUrl]=useState('');
  const [night,toggle]=useState(false);
  const [page,setPage]=useState('1');
  const [saved,save]=useState<number|null>(null);
  const key='bb-page:'+endpoint;
  useEffect(()=>{
    try{
      const prior=bookmarkPage(localStorage.getItem(key));
      if(prior)queueMicrotask(()=>{setPage(String(prior));save(prior)});
    }catch{}
  },[key]);
  useEffect(()=>{
    const controller=new AbortController();
    let resource='';
    fetch('/api/'+endpoint,{signal:controller.signal,cache:'no-store'}).then(async response=>{
      if(!response.ok)throw new Error();
      const blob=await response.blob();
      if(await blob.slice(0,5).text()!=='%PDF-')throw new Error();
      if(!controller.signal.aborted){
        resource=URL.createObjectURL(blob.slice(0,blob.size,'application/pdf'));
        setUrl(resource);
      }
    }).catch(()=>{if(!controller.signal.aborted)setUrl('failed')});
    return ()=>{controller.abort();if(resource)URL.revokeObjectURL(resource)};
  },[endpoint]);
  return url==='failed'?<p>{tr("PDF unavailable.")}</p>:url?<><div className="my-3 flex flex-wrap gap-3">
    <label>{tr("Page")}{" "}<input type="number" min={1} className="w-20 border p-2" value={page} onChange={e=>setPage(e.target.value)}/></label>
    <button disabled={!bookmarkPage(page)} onClick={()=>{save(bookmarkPage(page));try{localStorage.setItem(key,page)}catch{}}}>{tr("Bookmark & open")}</button>
    <button aria-pressed={night} onClick={()=>toggle(!night)}>{tr("Night reading")}</button>
    </div><iframe key={saved} style={{filter:night?'invert(1) hue-rotate(180deg)':'none'}} className="w-full h-[55vh]" src={pdfSource(url,saved)} title={tr("PDF preview")}/></>:<p>{tr("Loading PDF…")}</p>;
}

export function PreviewDialog({item,files,change,onClose}:{item:Item;files:Item[];change:(item:Item)=>void;onClose:()=>void}){
  const tr=useWorkspaceText();
  const endpoint=driveFilePath(item);
  const index=files.findIndex(f=>f.id===item.id);
  return <DriveDialog title={'Preview '+item.name} onClose={onClose}>
    {/\.(mp4|mov|webm|mkv|m4v|avi|3gp)$/i.test(item.name)?
      <video controls playsInline preload="metadata" className="w-full max-h-[55vh]" src={'/api/'+endpoint+'/video'}/>:
      /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(item.name)?
      <audio controls preload="metadata" className="w-full" src={'/api/'+endpoint+'/video'}/>:
      /\.pdf$/i.test(item.name)&&Number(item.bytes)<=33554432?<PDF key={endpoint} endpoint={endpoint}/>:
      <FilePreview endpoint={isPicture(item)?'photos/'+item.id+'/image':endpoint+'/preview'} name={item.name}/>}
    <div className="mt-4 flex items-center justify-between">
      <button disabled={index<=0} onClick={()=>change(files[index-1])}>{tr("Previous")}</button>
      <a className="underline" download href={'/api/'+endpoint}>Download</a>
      <button disabled={index<0||index>=files.length-1} onClick={()=>change(files[index+1])}>{tr("Next")}</button>
    </div>
  </DriveDialog>;
}
