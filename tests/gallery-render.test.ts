import assert from 'node:assert/strict';
import {test} from 'node:test';
import {encode} from 'blurhash';
import {PlaceholderCache,placeholderEdge,placeholderLimit,scrollWindowY,galleryStep,readCatalog,catalogBatch,GalleryCatalogPool} from '../apps/web/app/gallery-render';

test('gallery window quantizes scroll positions with bounded error',()=>{
  for(const height of [0,390,800,1080,3000]){
    const step=galleryStep(height);
    assert.ok(step>=128&&step<=768);
    for(let y=-1000;y<100000;y+=17){
      const origin=scrollWindowY(y,step);
      assert.ok(y>=origin&&y-origin<step);
      assert.ok(origin%step===0);
    }
  }
});
test('decoded BlurHash cache has a fixed bound, reuses recent pixels and rejects invalid hashes',()=>{
  const cache=new PlaceholderCache();
  const recent='LKO2?U%2Tw=w]~RBVZRi};RPxuwH';
  const pixels=cache.get(recent);
  assert.equal(pixels?.length,placeholderEdge*placeholderEdge*4);
  assert.equal(cache.get(recent),pixels);
  assert.equal(cache.get('invalid'),undefined);
  const hashes=new Set<string>();
  for(let i=0;i<1024;i++){
    hashes.add(encode(new Uint8ClampedArray([i%256,Math.floor(i/256)*64,(i*131)%256,255]),1,1,1,1));
  }
  assert.ok(hashes.size>placeholderLimit);
  for(const hash of hashes){cache.get(hash);assert.ok(cache.size<=placeholderLimit);}
  assert.equal(cache.size,placeholderLimit);
  assert.notEqual(cache.get(recent),pixels,'old decoded pixels should be evicted');
});

test('gallery catalog reuses repeated metadata without retaining unbounded intern tables',()=>{
  const pool=new GalleryCatalogPool();
  const sample={id:'a',bytes:'5',name:'a.jpg',uploadedAt:'2026-01-01',capturedAt:null,camera:null,width:1,height:1,latitude:null,longitude:null,media:'photo' as const,labels:['favourites'],manual:[],digest:null,albums:[],folders:[],archived:false};
  const a=pool.compact(sample),b=pool.compact({...sample,id:'b',labels:['favourites']});
  assert.equal(a.labels,b.labels);
  assert.equal(a.albums,b.folders);
  assert.equal(a.id,'a');assert.equal(b.id,'b');
  for(let i=0;i<20000;i++)pool.compact({...sample,id:'p'+i,camera:'camera'+i,labels:['label'+i]});
  assert.ok(pool.entries<=1536);
});

test('catalog stops at a batch boundary and continues without losing an upload',async()=>{
 const sample={bytes:'5',name:'a.jpg',uploadedAt:'2026-01-01',capturedAt:null,camera:null,width:1,height:1,latitude:null,longitude:null,media:'photo' as const,labels:[],manual:[],digest:null,albums:[],folders:[],archived:false};
 const fetchPage=async(cursor:string|null)=>{
  const start=Number(cursor),length=start===catalogBatch?1:500;
  return {items:Array.from({length},(_,i)=>({...sample,id:String(start+i)})),next:length===1?null:String(start+length)};
 };
 const first=await readCatalog({after:null,all:false},fetchPage);
 assert.equal(first.photos.length,20000);
 assert.equal(first.next,'20000');
 const last=await readCatalog({after:first.next,all:false},fetchPage);
 assert.deepEqual(last.photos.map(p=>p.id),['20000']);
 assert.equal(last.next,null);
 const all=await readCatalog({after:null,all:true},fetchPage);
 assert.equal(all.photos.length,20001);
 await assert.rejects(readCatalog({after:null,all:false},async cursor=>({items:last.photos,next:cursor==='a'?'b':'a'})),/cursor/);
 const controller=new AbortController();
 await assert.rejects(readCatalog({after:null,all:false},async()=>{controller.abort();return {items:last.photos,next:null};},undefined,controller.signal),{name:'AbortError'});
});
