import {Pool} from 'pg';
import {readFileSync} from 'node:fs';
import {claimHost,finishHost} from './host-operations';
async function main(){
  const [command,...args]=process.argv.slice(2);
  if(!process.env.DATABASE_URL)throw new Error('Host database unavailable');
  const db=new Pool({connectionString:process.env.DATABASE_URL});
  try{
    const destinations=command==='claim'&&args.length===5?args.pop()!.split(','):['default'];
    if(command==='claim'&&args.length===4&&args.every(v=>v==='0'||v==='1')){
      console.log(JSON.stringify(await claimHost(db,{backup:args[0]==='1',recover:args[1]==='1',update:args[2]==='1',alerts:args[3]==='1'},destinations)));
    }else if(command==='finish'&&args.length===2){
      await finishHost(db,args[0],args[1],JSON.parse(readFileSync(0,'utf8')));
      console.log('{}');
    }else throw new Error('Unknown host command');
  }finally{await db.end();}
}
main().catch(()=>{console.error('Host operation unavailable');process.exitCode=1;});
