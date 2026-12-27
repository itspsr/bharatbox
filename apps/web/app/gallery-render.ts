import {decode,isBlurhashValid} from 'blurhash';

// The gallery overscans two rows (at least 176 px). Measuring in 64 px steps
// avoids reconciling the same set of visible tiles for every scroll pixel.
export const scrollWindowY=(y:number)=>Math.floor(y/64)*64;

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
