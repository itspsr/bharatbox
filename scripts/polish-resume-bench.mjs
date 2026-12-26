// Real 2 GiB logical File; only one 8 MiB Blob is retained. Backend is a fault-injected fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {transmit} from '../apps/web/app/upload.ts';
const partBytes=8*1024*1024;
const count=256;
const block=new Blob([new Uint8Array(partBytes).fill(17)]);
const file=new File(Array(count).fill(block),'sample.mp4');
assert.equal(file.size,2*1024**3);
const stored=new Map();
let drop=true, attempted=0, peak=0;
const measure=()=>{peak=Math.max(peak,process.memoryUsage().rss/1048576)};
const original=globalThis.fetch;
globalThis.fetch=async (url,init)=>{
  const part=Number(String(url).split('/').at(-1));attempted++;
  if(drop&&part===231)throw new Error('simulated network drop');
  assert.ok(!stored.has(part),'already acknowledged part retransmitted');
  const data=new Uint8Array(await init.body.arrayBuffer());
  assert.equal(data.length,partBytes);
  stored.set(part,createHash('sha256').update(data).digest('hex'));measure();
  return new Response(null,{status:204});
};
const start=performance.now();
try{
  const session={id:'fixture',name:file.name,bytes:String(file.size),parent_id:null,partBytes,parts:[]};
  await assert.rejects(transmit(file,session,()=>measure()),/simulated network drop/);
  assert.equal(stored.size,230);
  drop=false;
  // Simulates a reloaded tab obtaining the durable server-side part receipt list.
  await transmit(file,{...session,parts:[...stored].map(([number,sha256])=>({number,sha256}))},()=>measure());
  assert.equal(stored.size,count);assert.equal(attempted,count+1);
  const expected=createHash('sha256').update(new Uint8Array(partBytes).fill(17)).digest('hex');
  assert.ok([...stored.values()].every(hash=>hash===expected));
  console.log(JSON.stringify({bytes:file.size,parts:count,dropAfter:230,attempts:attempted,seconds:((performance.now()-start)/1000).toFixed(2),peakRSSMiB:Math.ceil(peak),mode:'client simulation, not a real server transfer'}));
}finally{globalThis.fetch=original;}
