import {readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {db} from './request-auth';
import {claimMedia,processMedia} from './media-jobs';
let stopping=false;
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
for(const signal of ['SIGTERM','SIGINT'] as const)process.once(signal,()=>{stopping=true;});
async function run(){
  // Only the dedicated single-process worker container uses this private scratch folder.
  const scratch='/home/node/bb-media-work';
  if(process.env.TMPDIR===scratch){
    for(const name of await readdir(scratch)){
      if(/^bb-video-[a-zA-Z0-9]{6}$/.test(name))await rm(join(scratch,name),{recursive:true,force:true});
    }
  }
  while(!stopping){
    try{
      const job=await claimMedia(db);
      if(job)await processMedia(db,job);
      else await delay(1500);
    }catch{console.error('Media worker temporarily unavailable');await delay(5000);}
  }
  await db.end();
}
void run().catch(()=>{process.exitCode=1;});
