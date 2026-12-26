import {BadRequestException,ConflictException,HttpException} from '@nestjs/common';
import type {Request,Response} from 'express';
import type {QueryResult} from 'pg';
import {pipeline} from 'node:stream/promises';
import type {Readable} from 'node:stream';
import {ipKeyGenerator,rateLimit} from 'express-rate-limit';
import {db,publicOrigin} from './request-auth';
import {digest,fileName,token} from './security';
import * as drive from './drive';
import * as storage from './storage';
import {attachmentDisposition} from './preview';

const rootPath='/api/webdav/';
const methods='OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL, DELETE';
type Item=NonNullable<Awaited<ReturnType<typeof drive.liveItem>>>;
export const webdavRateLimit=rateLimit({windowMs:60000,limit:300,standardHeaders:'draft-8',legacyHeaders:false,keyGenerator:req=>ipKeyGenerator(req.socket.remoteAddress??'unknown')});
class DavError extends Error{constructor(readonly status:number){super('WebDAV request failed');}}
export function segments(path:string){
  if(path.length>4096)throw new DavError(414);
  try{
    return path.split('/').filter(Boolean).map(piece=>{
      const decoded=decodeURIComponent(piece).normalize('NFC');
      const name=fileName(decoded);
      if(!name||name!==decoded)throw new DavError(400);
      return name;
    });
  }catch{throw new DavError(400);}
}
export function byteRange(value:string|undefined,size:number){
  if(!value)return undefined;
  const match=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!match||(!match[1]&&!match[2]))throw new DavError(416);
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start> end||start>=size)throw new DavError(416);
  return {start,end};
}
function xml(value:string){return value.replace(/[<>&'"]/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[ch]!));}
function etag(item:Item){return '"'+digest(item.object_key??item.id)+'"';}
function href(path:string[],folder:boolean){return rootPath+path.map(encodeURIComponent).join('/')+(folder&&path.length?'/':'');}
function response(path:string[],item:Item){
  return '<D:response><D:href>'+xml(href(path,item.kind==='folder'))+'</D:href><D:propstat><D:prop>'+
    '<D:displayname>'+xml(item.name)+'</D:displayname><D:resourcetype>'+(item.kind==='folder'?'<D:collection/>':'')+'</D:resourcetype>'+
    '<D:getcontentlength>'+item.bytes+'</D:getcontentlength><D:getetag>'+xml(etag(item))+'</D:getetag>'+
    '</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>';
}
export async function davCredentials(owner:string){
  return (await db.query('SELECT id,label,expires_at AS "expiresAt" FROM webdav_credentials WHERE owner_id=$1 AND expires_at>now() ORDER BY expires_at',[owner])).rows;
}
export async function createDavCredential(owner:string,label:unknown){
  if(typeof label!=='string'||!label.trim()||label.length>80||/[\u0000-\u001f]/.test(label))throw new BadRequestException('Enter a device label.');
  const existing=(await drive.listItems(db,owner,null)).find(row=>row.name.toLowerCase()==='photos auto-upload');
  let folder=existing;
  if(!folder)folder=await drive.createFolder(db,owner,null,'Photos auto-upload');
  if(folder.kind!=='folder')throw new ConflictException('Rename the existing Photos auto-upload file first.');
  const raw=token();
  const row=await db.query('INSERT INTO webdav_credentials(token_hash,owner_id,folder_id,label,expires_at) VALUES($1,$2,$3,$4,now()+interval \'90 days\') RETURNING id,expires_at AS "expiresAt"',[digest(raw),owner,folder.id,label.trim()]);
  return {...row.rows[0],appPassword:raw};
}
async function authenticate(req:Request){
  const header=req.get('Authorization')??'';
  if(!/^Basic [A-Za-z0-9+/=]{1,1024}$/i.test(header))throw new DavError(401);
  const decoded=Buffer.from(header.slice(6),'base64').toString('utf8');
  const colon=decoded.indexOf(':');
  const user=decoded.slice(0,colon).toLowerCase(),secret=decoded.slice(colon+1);
  if(colon<1||!/^[-_A-Za-z0-9]{43}$/.test(secret))throw new DavError(401);
  const found=await db.query<{owner_id:string;folder_id:string}>(`SELECT c.owner_id,c.folder_id FROM webdav_credentials c
    JOIN users u ON u.id=c.owner_id WHERE u.email=$1 AND c.token_hash=$2 AND c.expires_at>now()`,[user,digest(secret)]);
  if(!found.rowCount)throw new DavError(401);
  return found.rows[0];
}
async function resolve(owner:string,folder:Item,path:string[]):Promise<Item|undefined>{
  let current:Item|undefined=folder;
  for(const name of path){
    if(!current||current.kind!=='folder')return undefined;
    const child:QueryResult<{id:string}>=await db.query<{id:string}>('SELECT id FROM drive_items WHERE owner_id=$1 AND parent_id=$2 AND lower(name)=lower($3) AND trashed_at IS NULL',[owner,current.id,name]);
    if(!child.rows[0])return undefined;
    current=await drive.liveItem(db,owner,child.rows[0].id)??undefined;
  }
  return current;
}
async function upload(req:Request,owner:string,parent:Item,name:string,item:Item|undefined){
  const declared=req.get('Content-Length');
  const size=Number(declared);
  if(!declared||!/^\d+$/.test(declared)||!Number.isSafeInteger(size)||size>storage.partBytes*10000)throw new DavError(411);
  if(item?.kind==='folder')throw new DavError(405);
  if(item&&req.get('If-None-Match')==='*')throw new DavError(412);
  if(req.get('If-Match')&&(!item||![etag(item),'*'].includes(req.get('If-Match')!)))throw new DavError(412);
  const session=await storage.startUpload(db,owner,parent.id,name,size,item?.id??null);
  try{
    let part=1,offset=0,total=0,buffer=Buffer.allocUnsafe(Math.min(storage.partBytes,size));
    for await(const data of req){
      const chunk=Buffer.isBuffer(data)?data:Buffer.from(data);
      total+=chunk.length;if(total>size)throw new DavError(400);
      let index=0;
      while(index<chunk.length){
        const used=Math.min(chunk.length-index,buffer.length-offset);
        chunk.copy(buffer,offset,index,index+used);offset+=used;index+=used;
        if(offset===buffer.length){
          await storage.putPart(db,owner,session.id,part++,buffer);
          buffer=Buffer.allocUnsafe(Math.min(storage.partBytes,size-((part-1)*storage.partBytes)));offset=0;
        }
      }
    }
    if(total!==size||offset!==0)throw new DavError(400);
    await storage.finishUpload(db,owner,session.id);
  }catch(error){await storage.cancelUpload(db,owner,session.id).catch(()=>{});throw error;}
}
async function smallBody(req:Request){
  let read=0;for await(const chunk of req){read+=chunk.length;if(read>16384)throw new DavError(413);}
}
export async function webdav(req:Request,res:Response){
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','DAV':'1','Allow':methods});
  try{
    if(!publicOrigin.startsWith('https://')&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicOrigin))throw new DavError(403);
    if(req.get('Origin')&&req.get('Origin')!==publicOrigin)throw new DavError(403);
    if(req.method==='OPTIONS'){res.status(204).end();return;}
    const identity=await authenticate(req);
    const owner=identity.owner_id;
    const folder=await drive.liveItem(db,owner,identity.folder_id);
    if(!folder||folder.kind!=='folder')throw new DavError(404);
    const path=segments(req.path),item=await resolve(owner,folder,path);
    if(req.method==='PROPFIND'){
      await smallBody(req);
      if(!item)throw new DavError(404);
      const depth=req.get('Depth')??'infinity';
      if(!['0','1'].includes(depth))throw new DavError(403);
      let body=response(path,item);
      if(depth==='1'&&item.kind==='folder'){
        const children=await db.query<Item>('SELECT id,owner_id,parent_id,name,kind,bytes,object_key,trashed_at FROM drive_items WHERE owner_id=$1 AND parent_id=$2 AND trashed_at IS NULL ORDER BY lower(name),id LIMIT 5001',[owner,item.id]);
        if(children.rows.length>5000)throw new DavError(507);
        body+=children.rows.map(child=>response([...path,child.name],child)).join('');
      }
      res.status(207).type('application/xml').send('<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">'+body+'</D:multistatus>');return;
    }
    if(req.method==='GET'||req.method==='HEAD'){
      if(!item||item.kind!=='file'||!item.object_key)throw new DavError(404);
      const size=Number(item.bytes);
      res.set({'ETag':etag(item),'Accept-Ranges':'bytes','Content-Type':'application/octet-stream','Content-Disposition':attachmentDisposition(item.name)});
      if(req.get('If-None-Match')===etag(item)){res.status(304).end();return;}
      let range;
      try{range=byteRange(req.get('Range'),size);}catch{res.set('Content-Range','bytes */'+size);throw new DavError(416);}
      if(range)res.status(206).set({'Content-Range':`bytes ${range.start}-${range.end}/${size}`,'Content-Length':String(range.end-range.start+1)});
      else res.set('Content-Length',String(size));
      if(req.method==='HEAD'){res.end();return;}
      const object=await storage.readObject(item.object_key,range?`bytes=${range.start}-${range.end}`:undefined);
      if(!object.Body)throw new DavError(404);
      await pipeline(object.Body as Readable,res);return;
    }
    if(!path.length)throw new DavError(405);
    if(req.method==='DELETE'){
      if(!item)throw new DavError(404);
      await drive.trashItem(db,owner,item.id);res.status(204).end();return;
    }
    const parent=await resolve(owner,folder,path.slice(0,-1));
    if(!parent||parent.kind!=='folder')throw new DavError(409);
    const name=path.at(-1)!;
    if(req.method==='MKCOL'){
      await smallBody(req);
      if(item)throw new DavError(405);
      await drive.createFolder(db,owner,parent.id,name);res.status(201).end();return;
    }
    if(req.method==='PUT'){await upload(req,owner,parent,name,item);res.status(item?204:201).end();return;}
    throw new DavError(405);
  }catch(error){
    if(res.headersSent){res.destroy();return;}
    res.removeHeader('Content-Length');
    const status=error instanceof DavError?error.status:error instanceof HttpException?error.getStatus():503;
    if(status===401)res.set('WWW-Authenticate','Basic realm="BharatBox photo upload"');
    res.status(status).end();
  }
}
