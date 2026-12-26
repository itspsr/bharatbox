import {db} from './request-auth';
import {claimMedia,processMedia} from './media-jobs';
let stopping=false;
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
for(const signal of ['SIGTERM','SIGINT'] as const)process.once(signal,()=>{stopping=true;});
async function run(){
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
