const encoder = new TextEncoder();
const magic = encoder.encode('BBV1');
export const vaultLimit = 32 * 1024 * 1024;
export const envelopeLimit = vaultLimit + 2048;

function random(bytes: number) {
  return crypto.getRandomValues(new Uint8Array(bytes));
}

export function newRecoveryKey() {
  return 'BBK1-' + btoa(String.fromCharCode(...random(32)));
}

async function recoveryKey(text: string) {
  if (!/^BBK1-[A-Za-z0-9+/]{43}=$/.test(text)) throw new Error('Invalid recovery key');
  return aes(Uint8Array.from(atob(text.slice(5)), c => c.charCodeAt(0)));
}

function aes(bytes: BufferSource) {
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function passwordKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

function cipher(iv: Uint8Array<ArrayBuffer>, additionalData: Uint8Array<ArrayBuffer>) {
  return { name: 'AES-GCM', iv, additionalData };
}

function validName(name: string) {
  return name && name !== '.' && name !== '..' && !/[\\/]/.test(name) &&
    !Array.from(name).some(c => c.charCodeAt(0) < 32) && encoder.encode(name).length <= 1024;
}

// Fixed header: magic, salt, three 96-bit IVs, two authenticated wraps of a random data key.
// The payload authenticates the entire header, including the unused recovery or password wrap.
export async function seal(file: File, password: string, recovery: string) {
  if (file.size > vaultLimit || !validName(file.name) || password.length < 12) throw new Error('Invalid vault input');
  const key = random(32);
  const prefix = new Uint8Array([...magic, ...random(52)]);
  const wrap = async (k: CryptoKey, start: number) =>
    crypto.subtle.encrypt(cipher(prefix.slice(start, start + 12), prefix), k, key);
  const backup = await wrap(await recoveryKey(recovery), 32);
  const primary = await wrap(await passwordKey(password, prefix.slice(4, 20)), 20);
  const header = new Uint8Array(await new Blob([prefix, primary, backup]).arrayBuffer());
  const payload = await new Blob([file.name, new Uint8Array(1), file]).arrayBuffer();
  const encrypted = await crypto.subtle.encrypt(cipher(prefix.slice(44), header), await aes(key), payload);
  return new File([header, encrypted], crypto.randomUUID() + '.bbvault', { type: 'application/octet-stream' });
}

export async function unseal(data: Blob, credential: { password: string } | { recovery: string }) {
  if (data.size > envelopeLimit || data.size < 170) throw new Error('Invalid envelope');
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (!magic.every((b, i) => bytes[i] === b)) throw new Error('Unsupported envelope');
  const backup = 'recovery' in credential;
  const wrapping = backup ? await recoveryKey(credential.recovery)
    : await passwordKey(credential.password, bytes.slice(4, 20));
  const key = await crypto.subtle.decrypt(cipher(backup ? bytes.slice(32, 44) : bytes.slice(20, 32), bytes.slice(0, 56)),
    wrapping, backup ? bytes.slice(104, 152) : bytes.slice(56, 104));
  const raw = new Uint8Array(await crypto.subtle.decrypt(cipher(bytes.slice(44, 56), bytes.slice(0, 152)),
    await aes(key), bytes.subarray(152)));
  const separator = raw.indexOf(0);
  if (separator < 1 || separator > 1024) throw new Error('Invalid name');
  const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw.subarray(0, separator));
  if (!validName(name)) throw new Error('Invalid name');
  return new File([raw.subarray(separator + 1)], name, { type: 'application/octet-stream' });
}

// BBV2 stores an authenticated BBV1 manifest wrapping a fresh content key,
// original filename and length. Each 4 MiB chunk has a distinct counter IV.
export const streamLimit = 4 * 1024 ** 3;
const block = 4 * 1024 ** 2;
// Drop exclusively owned large backing stores after the last asynchronous consumer.
// Older engines release them on the next garbage collection.
function releaseBuffer(buffer:ArrayBuffer){
  const owned=buffer as ArrayBuffer & {transfer?:(size:number)=>ArrayBuffer};
  if(buffer.byteLength)owned.transfer?.(0);
}
type Sink = (bytes: Uint8Array<ArrayBuffer>) => Promise<void>;
function counter(i: number) {
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8,i);
  return iv;
}
export async function sealStream(file:File,password:string,recovery:string,write:Sink){
  if(!validName(file.name)||file.size>streamLimit||file.size===0)throw Error('Invalid file');
  const key=random(32), content=await aes(key);
  const length=new Uint8Array(8);
  new DataView(length.buffer).setFloat64(0,file.size);
  const wrapped=await seal(new File([key,length],file.name),password,recovery);
  const prefix=new Uint8Array(8);
  prefix.set(encoder.encode('BBV2'));
  new DataView(prefix.buffer).setUint32(4,wrapped.size);
  const header=new Uint8Array(await new Blob([prefix,wrapped]).arrayBuffer());
  await write(header);
  for(let i=0;i*block<file.size;i++){
    const raw=await file.slice(i*block,(i+1)*block).arrayBuffer();
    await write(new Uint8Array(await crypto.subtle.encrypt(cipher(counter(i),header),content,raw)));
  }
}
export async function openStream(file:Blob,credential:{password:string}|{recovery:string},write:Sink){
  const start=new DataView(await file.slice(0,8).arrayBuffer());
  const size=start.getUint32(4);
  const v3=start.getUint32(0)===0x42425633;
  if((!v3&&start.getUint32(0)!==0x42425632)||size>2048)throw Error('Invalid header');
  const header=new Uint8Array(await file.slice(0,8+size).arrayBuffer());
  const meta=await unseal(file.slice(8,8+size),credential);
  if(meta.size!==40)throw Error('Invalid manifest');
  const bytes=await meta.arrayBuffer(), content=await aes(bytes.slice(0,32));
  const length=new DataView(bytes).getFloat64(32);
  const count=Math.ceil(length/block), overhead=v3?28:16;
  if(!Number.isSafeInteger(length)||length<=0||length>streamLimit||file.size!==header.length+length+count*overhead)throw Error('Incomplete file');
  for(let i=0;i<count;i++){
    const offset=header.length+i*(block+overhead);
    const encrypted=await file.slice(offset,offset+block+overhead).arrayBuffer();
    const plaintext=v3?await unpack(header,content,i,new Uint8Array(encrypted)):new Uint8Array(await crypto.subtle.decrypt(cipher(counter(i),header),content,encrypted));
    releaseBuffer(encrypted);
    await write(plaintext);
  }
  return meta.name;
}

// Only publish the result after all writes and authentication checks succeed.
export async function stageVault(file:File,credential:{password:string}|{recovery:string},protect?:{password:string;recovery:string}){
  const dir=await navigator.storage.getDirectory();
  const id=crypto.randomUUID()+'.bbvault';
  const handle=await dir.getFileHandle(id,{create:true});
  const remove=()=>dir.removeEntry(id).catch(()=>undefined);
  try{
    const stream=await handle.createWritable();
    const write:Sink=async bytes=>{
      await stream.write(bytes);
      // The authenticated header is reused by every chunk.
      if(!protect||bytes.length>2056)releaseBuffer(bytes.buffer);
    };
    let name=id;
    try{
      if(protect){
        const identity=encoder.encode(JSON.stringify([file.name,file.size,file.lastModified,protect.recovery]));
        const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',identity))).join('-');
        await navigator.locks.request(id,async()=>{
          const cache=await dir.getDirectoryHandle(id,{create:true});
          await checkpointSeal(file,protect,write,{
            async get(index){
              try{
                const entry=await (await cache.getFileHandle(String(index))).getFile();
                if(entry.size>block+28)throw Error('Invalid checkpoint');
                return entry.size?new Uint8Array(await entry.arrayBuffer()):undefined;
              }catch(e){if((e as Error).name!=='NotFoundError')throw e;}
            },
            async put(index,data){
              const output=await (await cache.getFileHandle(String(index),{create:true})).createWritable();
              try{await output.write(data);await output.close();}
              catch(e){await output.abort().catch(()=>undefined);throw e;}
            }
          });
          await stream.close();
          await dir.removeEntry(id,{recursive:true}).catch(()=>undefined);
        });
      }
      else {name=await openStream(file,credential,write);await stream.close();}
    }catch(error){await stream.abort().catch(()=>undefined);throw error;}
    return {file:new File([await handle.getFile()],name),remove};
  }catch(error){await remove();throw error;}
}

// BBV3 binds the chunk number to the header. Every retry gets a fresh random IV.
function chunkParams(header:Uint8Array<ArrayBuffer>,i:number,iv:Uint8Array<ArrayBuffer>){
  const aad=new Uint8Array(header.length+12);
  aad.set(header);aad.set(counter(i),header.length);
  return cipher(iv,aad);
}
async function unpack(header:Uint8Array<ArrayBuffer>,key:CryptoKey,i:number,bytes:Uint8Array<ArrayBuffer>){
  return new Uint8Array(await crypto.subtle.decrypt(chunkParams(header,i,bytes.subarray(0,12)),key,bytes.subarray(12)));
}
type Cache={get:(i:number)=>Promise<Uint8Array<ArrayBuffer>|undefined>;put:(i:number,b:Uint8Array<ArrayBuffer>)=>Promise<void>};
export async function checkpointSeal(file:File,auth:{password:string;recovery:string},write:Sink,cache:Cache){
  if(!validName(file.name)||!file.size||file.size>streamLimit)throw Error('Invalid file');
  let header=await cache.get(-1);
  if(!header){
    const length=new Uint8Array(8);
    new DataView(length.buffer).setFloat64(0,file.size);
    const wrapped=await seal(new File([random(32),length],file.name),auth.password,auth.recovery);
    const prefix=new Uint8Array(8);
    prefix.set(encoder.encode('BBV3'));new DataView(prefix.buffer).setUint32(4,wrapped.size);
    header=new Uint8Array(await new Blob([prefix,wrapped]).arrayBuffer());
    await cache.put(-1,header);
  }
  const view=new DataView(header.buffer,header.byteOffset,header.length);
  if(view.getUint32(0)!==0x42425633||view.getUint32(4)!==header.length-8||header.length>2056)throw Error('Checkpoint damaged');
  const wrapped=new Blob([header.subarray(8)]);
  const meta=await unseal(wrapped,{password:auth.password});
  const bytes=await meta.arrayBuffer();
  if(meta.size!==40||meta.name!==file.name||new DataView(bytes).getFloat64(32)!==file.size)throw Error('File changed');
  await unseal(wrapped,{recovery:auth.recovery});
  const key=await aes(bytes.slice(0,32));
  await write(header);
  for(let i=0;i*block<file.size;i++){
    const raw=new Uint8Array(await file.slice(i*block,(i+1)*block).arrayBuffer());
    let part=await cache.get(i);
    if(part){
      const previous=await unpack(header,key,i,part);
      if(previous.length!==raw.length||!previous.every((v,j)=>v===raw[j]))throw Error('Source changed');
      releaseBuffer(previous.buffer);
    }else{
      const iv=random(12);
      const encrypted=await crypto.subtle.encrypt(chunkParams(header,i,iv),key,raw);
      part=new Uint8Array(12+encrypted.byteLength);
      part.set(iv);part.set(new Uint8Array(encrypted),12);
      releaseBuffer(encrypted);
      await cache.put(i,part);
    }
    releaseBuffer(raw.buffer);
    await write(part);
  }
}
