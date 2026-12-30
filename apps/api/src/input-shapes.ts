// Keep the account format check linear, including for malformed input.
export function validAccountEmail(value:string){
  if(!value||value.length>254||/\s/u.test(value))return false;
  const at=value.indexOf('@');
  if(at<1||at!==value.lastIndexOf('@'))return false;
  const dot=value.indexOf('.',at+2);
  return dot>at+1&&dot<value.length-1;
}

export function validUploadPart(bytes:number,part:number,body:unknown,size:number):body is Buffer {
  if(!Number.isSafeInteger(part)||part<1||part>10000||!Number.isSafeInteger(bytes)||bytes<1)return false;
  if(!Buffer.isBuffer(body)||!(body instanceof Uint8Array))return false;
  const remaining=bytes-(part-1)*size;
  return remaining>0&&body.byteLength===Math.min(remaining,size);
}
