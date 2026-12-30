import {decode,isBlurhashValid} from 'blurhash';

// Keep a row margin and move the window in small
// increments rather than reconciling on every scroll pixel.
export const galleryStep=(height:number)=>Math.max(128,Math.min(256,Math.floor(height*.24)));
export const scrollWindowY=(y:number,step=128)=>Math.floor(y/step)*step;

export const placeholderEdge=24;
export const placeholderLimit=256;
export class PlaceholderCache {
  private readonly data=new Map<string,Uint8ClampedArray<ArrayBuffer>>();
  get size(){return this.data.size;}
  get(hash:string) {
    const existing=this.data.get(hash);
    if(existing){
      this.data.delete(hash);
      this.data.set(hash,existing);
      return existing;
    }
    if(!isBlurhashValid(hash).result)return undefined;
    const pixels=new Uint8ClampedArray(decode(hash,placeholderEdge,placeholderEdge));
    this.data.set(hash,pixels);
    if(this.data.size>placeholderLimit)this.data.delete(this.data.keys().next().value!);
    return pixels;
  }
}

// Intern only short, frequently repeated catalog values. The pool itself is
// bounded; unique filenames, IDs and user-entered paths never enter it.
export class GalleryCatalogPool {
  private readonly strings=new Map<string,string>();
  private readonly arrays=new Map<string,string[]>();
  private readonly empty:string[]=[];
  private text(value:string|null|undefined){
    if(value==null||value.length>128)return value;
    const prior=this.strings.get(value);
    if(prior!==undefined)return prior;
    if(this.strings.size<1024)this.strings.set(value,value);
    return value;
  }
  private tags(values:string[]){
    if(!values.length)return this.empty;
    if(values.length>4||values.some(value=>value.length>64))return values;
    const key=JSON.stringify(values),prior=this.arrays.get(key);
    if(prior)return prior;
    if(this.arrays.size<512)this.arrays.set(key,values);
    return values;
  }
  get entries(){return this.strings.size+this.arrays.size;}
  compact(photo:import('./photo-library').Photo){
    return {...photo,uploadedAt:this.text(photo.uploadedAt)!,capturedAt:this.text(photo.capturedAt)??null,
      camera:this.text(photo.camera)??null,color:this.text(photo.color),blurhash:this.text(photo.blurhash),
      labels:this.tags(photo.labels),manual:this.tags(photo.manual),albums:this.tags(photo.albums),folders:this.tags(photo.folders)};
  }
}

type Photo=import('./photo-library').Photo;
type CatalogPage={items:Photo[];next:string|null};
export const catalogBatch=20000;

// The API returns at most 500 items. Keep its opaque cursor, never a slice
// of the next batch. Only an explicit whole-library operation lifts the cap.
export async function readCatalog(range:{after:string|null;all:boolean},
  fetchPage:(after:string|null)=>Promise<CatalogPage>,onFirst?:(photos:Photo[])=>void,signal?:AbortSignal){
  const photos=new Map<string,Photo>(),seen=new Set<string>();
  const pool=new GalleryCatalogPool();
  let next=range.after,received=0;
  do {
    signal?.throwIfAborted();
    if(next)seen.add(next);
    const page=await fetchPage(next);
    signal?.throwIfAborted();
    if(page.items.length>500||page.next&&(!page.items.length||seen.has(page.next)))
      throw new Error('Gallery cursor did not advance');
    const compact=page.items.map(photo=>pool.compact(photo));
    if(!received&&page.next)onFirst?.(compact);
    for(const photo of compact)photos.set(photo.id,photo);
    received+=compact.length;
    next=page.next;
  }while(next&&(range.all||received<catalogBatch));
  return {photos:Array.from(photos.values()),next};
}
