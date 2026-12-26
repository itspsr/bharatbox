import assert from 'node:assert/strict';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import sharp from 'sharp';
import {derivePhoto} from '../apps/api/src/media-derivatives.ts';
const count=500;
const sample=await sharp({create:{width:640,height:480,channels:3,background:'#426c79'}}).png().toBuffer();
const delay=monitorEventLoopDelay({resolution:10});delay.enable();
let bytes=0,peak=0;
const start=performance.now();
for(let i=0;i<count;i++){
 const result=await derivePhoto(sample);
 assert.ok(result.small.length&&result.large.length);
 bytes+=result.small.length+result.large.length;
 peak=Math.max(peak,process.memoryUsage().rss/1048576);
}
const seconds=(performance.now()-start)/1000;delay.disable();
console.log(JSON.stringify({photos:count,seconds:seconds.toFixed(2),photosPerSecond:(count/seconds).toFixed(2),peakRSSMiB:Math.ceil(peak),eventLoopP95Ms:(delay.percentile(95)/1e6).toFixed(2),derivativeBytes:bytes,mode:'synthetic 640x480 processing, not browser or real upload benchmark'}));
