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
