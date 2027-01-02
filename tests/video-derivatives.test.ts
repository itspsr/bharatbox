import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {deriveVideo} from '../apps/api/src/video-derivatives';
import sharp from 'sharp';

test('synthetic 1080p retry after cancellation yields a WebP poster and H.264/AAC preview',async(t)=>{
  // Main CI installs ffmpeg; the coverage workflow runner does not ship it.
  // Skip there instead of failing the whole coverage/SonarQube job.
  if(spawnSync('ffmpeg',['-version']).error||spawnSync('ffprobe',['-version']).error){t.skip('ffmpeg/ffprobe not installed');return;}
  const source=execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=s=1920x1080:r=12',
    '-f','lavfi','-i','anullsrc','-t','1','-threads','1','-c:v','libx264','-preset','ultrafast','-c:a','aac','-f','matroska','-live','0','pipe:1'],{maxBuffer:8000000});
  const stop=new AbortController();
  await assert.rejects(deriveVideo(Readable.from(source),source.length,false,stop.signal,()=>stop.abort()),{name:'AbortError'});
  assert.ok(stop.signal.aborted);
  const signal=new AbortController().signal;
  await assert.rejects(deriveVideo(Readable.from(Buffer.of(1,2)),2,false,signal));
  await assert.rejects(deriveVideo(Readable.from(source),source.length+1,false,signal));
  const start=performance.now();
  const result=await deriveVideo(Readable.from(source),source.length,true,signal);
  assert.equal(result.width,1920);
  assert.equal(result.height,1080);
  assert.equal((await sharp(result.poster).metadata()).format,'webp');
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width','-of','json','pipe:0'],{input:result.preview}).toString()).streams;
  assert.equal(streams[0].codec_name,'h264');
  assert.equal(streams[0].width,480);
  assert.equal(streams[1].codec_name,'aac');
  console.log({elapsedMs:Math.round(performance.now()-start),sourceBytes:source.length,previewBytes:result.preview.length});
});

test('video preview reports a missing encoder/probe without changing the source',async()=>{
  const before=process.env.PATH;
  try{
    process.env.PATH='/nonexistent-bharatbox-test-tools';
    const source=Buffer.from('synthetic disposable source');
    const copy=Buffer.from(source);
    await assert.rejects(deriveVideo(Readable.from(source),source.length,false,new AbortController().signal),{code:'ENOENT'});
    assert.deepEqual(source,copy);
  }finally{
    if(before===undefined)delete process.env.PATH;
    else process.env.PATH=before;
  }
});
