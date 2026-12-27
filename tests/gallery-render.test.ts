import assert from 'node:assert/strict';
import {test} from 'node:test';
import {encode} from 'blurhash';
import {PlaceholderCache,placeholderEdge,placeholderLimit,scrollWindowY,galleryStep} from '../apps/web/app/gallery-render';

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
