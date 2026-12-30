// Run only against an empty, isolated recovery store. The export is mounted read-only.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {S3Client,PutObjectCommand,CreateMultipartUploadCommand,UploadPartCommand,CompleteMultipartUploadCommand,AbortMultipartUploadCommand,GetObjectCommand} from '@aws-sdk/client-s3';
import storage from '../../dist/storage.js';
const {prepareStorage}=storage;
const bucket='bharatbox',width=8*1024*1024;
const client=new S3Client({endpoint:process.env.S3_ENDPOINT,forcePathStyle:true,region:'us-east-1'});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
async function checksum(body){
 const hash=createHash('sha256');
 let size=0;
 for await(const chunk of body){hash.update(chunk);size+=chunk.length;}
 return [size,hash.digest('hex')];
}
async function upload(key,path,size){
 if(size<=width){
  await client.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:createReadStream(path),ContentLength:size}));
  return;
 }
 const {UploadId}=await client.send(new CreateMultipartUploadCommand({Bucket:bucket,Key:key}));
 const handle=await open(path,'r');
 try{
  const parts=[];
  let offset=0;
  while(offset<size){
   const chunk=Buffer.alloc(Math.min(width,size-offset));
   let read=0;
   while(read<chunk.length){
    const {bytesRead}=await handle.read(chunk,read,chunk.length-read,offset+read);
    if(!bytesRead)throw Error('Export changed');
    read+=bytesRead;
   }
   const PartNumber=parts.length+1;
   const {ETag}=await client.send(new UploadPartCommand({Bucket:bucket,Key:key,UploadId,PartNumber,Body:chunk}));
   parts.push({PartNumber,ETag});offset+=read;
  }
  await client.send(new CompleteMultipartUploadCommand({Bucket:bucket,Key:key,UploadId,MultipartUpload:{Parts:parts}}));
 }catch(error){
  await client.send(new AbortMultipartUploadCommand({Bucket:bucket,Key:key,UploadId})).catch(()=>{});
  throw error;
 }finally{await handle.close();}
}
async function main(){
 await prepareStorage();
 const hashes=new Map();
 for await(const line of createInterface({input:createReadStream('/recovery/manifest.jsonl'),crlfDelay:Infinity})){
  const [name,hash]=JSON.parse(line);hashes.set(name,hash);
 }
 let count=0;
 for await(const line of createInterface({input:createReadStream('/recovery/catalog.jsonl'),crlfDelay:Infinity})){
  const [id,key,size]=JSON.parse(line);
  if(!uuid.test(id)||typeof key!=='string'||!key||Buffer.byteLength(key)>1024||/[\u0000-\u001f]/.test(key)||!Number.isSafeInteger(size)||size<0||size>width*10000)throw Error('Invalid catalog');
  const path='/recovery/objects/'+id,hash=hashes.get('objects/'+id);
  const [originalBytes,originalHash]=await checksum(createReadStream(path));
  if(originalBytes!==size||originalHash!==hash)throw Error('Invalid original');
  await upload(key,path,size);
  const {Body}=await client.send(new GetObjectCommand({Bucket:bucket,Key:key}));
  const [bytes,actualHash]=await checksum(Body);
  if(bytes!==size||actualHash!==hash)throw Error('Object verification failed');
  count++;
 }
 console.log('Verified restored original objects: '+count);
}
main().catch(()=>{console.error('Recovery object import failed');process.exitCode=1;}).finally(()=>client.destroy());
