import {decode,isBlurhashValid} from 'blurhash';

// Keep at least a two-row margin and move the window in viewport-sized
// increments rather than reconciling on every scroll pixel.
export const galleryStep=(height:number)=>Math.max(128,Math.min(768,Math.floor(height*.8)));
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
