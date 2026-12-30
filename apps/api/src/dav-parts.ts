import {mkdtemp,open,rm,statfs,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export class DavSpoolError extends Error {
  constructor(readonly status:number){super('WebDAV temporary upload unavailable');}
}

// Unknown-length uploads are limited and staged on disk before reserving storage.
// The temporary file is unlinked while open on Linux; a process crash releases it.
const maxSpoolBytes=512*1024*1024;
let spoolBusy=false;
export async function withDavSpool<T>(source:AsyncIterable<Uint8Array>,quota:number,
  consume:(source:AsyncIterable<Uint8Array>,size:number)=>Promise<T>,directory=tmpdir()){
  if(spoolBusy)throw new DavSpoolError(503);
  spoolBusy=true;
  let path:string|undefined;
  let handle:Awaited<ReturnType<typeof open>>|undefined;
  try{
    const disk=await statfs(directory);
    const capacity=Math.max(0,Math.min(maxSpoolBytes,quota,disk.bavail*disk.bsize-256*1024*1024));
    path=await mkdtemp(join(directory,'bb-dav-'));
    const file=join(path,'upload');
    handle=await open(file,'wx+',0o600);
    if(process.platform!=='win32'){
      await unlink(file);
      await rm(path,{recursive:true});
      path=undefined;
    }
    let size=0;
    for await(const chunk of source){
      if(chunk.length>capacity-size)throw new DavSpoolError(413);
      let offset=0;
      while(offset<chunk.length){
        const {bytesWritten}=await handle.write(chunk,offset,chunk.length-offset,size+offset);
        if(!bytesWritten)throw new DavSpoolError(507);
        offset+=bytesWritten;
      }
      size+=chunk.length;
    }
    return await consume(handle.createReadStream({start:0,autoClose:false}),size);
  }catch(e){
    if((e as NodeJS.ErrnoException).code==='ENOSPC')throw new DavSpoolError(507);
    throw e;
  }finally{
    try{await handle?.close();}finally{
      try{if(path)await rm(path,{recursive:true,force:true});}finally{spoolBusy=false;}
    }
  }
}

export class DavLengthError extends Error {
  constructor(){super('WebDAV upload length differs from its declaration');}
}

/** Deliver exact fixed-size parts without buffering the full request. */
export async function streamDavParts(
  source:AsyncIterable<Uint8Array>,size:number,partBytes:number,
  save:(number:number,content:Buffer)=>Promise<unknown>,
){
  if(!Number.isSafeInteger(size)||size<0||!Number.isSafeInteger(partBytes)||partBytes<1)throw new DavLengthError();
  let received=0,written=0,part=1,offset=0;
  let buffer=Buffer.allocUnsafe(Math.min(partBytes,size));
  for await(const data of source){
    const chunk=Buffer.isBuffer(data)?data:Buffer.from(data);
    if(chunk.length>size-received)throw new DavLengthError();
    received+=chunk.length;
    let index=0;
    while(index<chunk.length){
      const used=Math.min(chunk.length-index,buffer.length-offset);
      chunk.copy(buffer,offset,index,index+used);offset+=used;index+=used;
      if(offset===buffer.length){
        await save(part++,buffer);
        written+=buffer.length;
        // The last part may be smaller than a full chunk. Allocate zero bytes
        // when complete instead of subtracting a full part from that remainder.
        buffer=Buffer.allocUnsafe(Math.min(partBytes,size-written));offset=0;
      }
    }
  }
  if(received!==size||written!==size||offset!==0)throw new DavLengthError();
}
