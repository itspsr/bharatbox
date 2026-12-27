import {execFile} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {promisify} from 'node:util';

const exec=promisify(execFile);
export const maxVideoBytes=1073741824;
const maxOutput=33554432;
// No playlists, remote sources, external data references or user-supplied flags.
const inputFlags=['-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi','-threads','1'];

export async function deriveVideo(source:AsyncIterable<Uint8Array>,expected:number,saver:boolean,signal:AbortSignal,progress?:(percent:number)=>void){
  if(!Number.isSafeInteger(expected)||expected<=0||expected>maxVideoBytes)throw new Error('Video size');
  const dir=await mkdtemp(join(tmpdir(),'bb-video-'));
  const input=join(dir,'input'),output=join(dir,'preview.mp4'),poster=join(dir,'poster.webp');
  const options={signal,env:{PATH:process.env.PATH},timeout:145000,killSignal:'SIGKILL' as const,maxBuffer:65536};
  try{
    async function* limited(){
      let length=0;
      for await(const chunk of source){
        length+=chunk.byteLength;
        if(length>expected)throw new Error('Video size');
        yield chunk;
      }
      if(length!==expected)throw new Error('Video size');
    }
    await pipeline(limited(),createWriteStream(input,{flags:'wx',mode:0o600}),{signal});
    const probe=await exec('ffprobe',['-v','error',...inputFlags,'-select_streams','V:0',
      '-show_entries','stream=width,height:format=duration','-of','json',input],{...options,timeout:15000});
    const meta=JSON.parse(probe.stdout);
    const {width,height}=meta.streams[0];
    const duration=Number(meta.format.duration);
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>16777216||
       !Number.isFinite(duration)||duration<=0||duration>300)throw new Error('Unsupported dimensions or duration');
    const edge=saver?480:720;
    const scale=(size:number)=>`scale=w=min(iw\\,${size}):h=min(ih\\,${size}):force_original_aspect_ratio=decrease:force_divisible_by=2`;
    const transcode=exec('ffmpeg',['-progress','pipe:1','-nostdin','-v','error','-xerror','-filter_threads','1',...inputFlags,'-i',input,
      '-map','0:V:0','-map_metadata','-1','-frames:v','1','-vf',scale(480),'-c:v','libwebp','-threads','1',poster,
      '-map','0:V:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1','-vf',scale(edge)+',fps=24',
      '-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-threads','1','-b:v',saver?'240k':'480k',
      '-maxrate','600k','-bufsize','1200k','-c:a','aac','-ac','2','-b:a','64k','-movflags','+faststart',
      '-t','300','-fs',String(maxOutput),output],options);
    let pending='';
    transcode.child.stdout?.on('data',chunk=>{
      const lines=(pending+chunk.toString()).split('\n');
      pending=lines.pop()??'';
      for(const line of lines){
        const match=/^out_time_us=(\d+)$/.exec(line);
        if(match)progress?.(Math.min(99,Math.floor(Number(match[1])/duration/10000)));
      }
    });
    progress?.(0);
    await transcode;
    signal.throwIfAborted();
    if((await stat(output)).size>=maxOutput||(await stat(poster)).size>1048576)throw new Error('Output size');
    return {width,height,duration,poster:await readFile(poster),preview:await readFile(output)};
  }finally{await rm(dir,{recursive:true,force:true});}
}
