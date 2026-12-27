import {recordVaultRequest} from './vault-audit';
import {DavLengthError,DavSpoolError,streamDavParts,withDavSpool} from './dav-parts';
import {BadRequestException,ConflictException,HttpException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {accountTransaction} from './auth';
import type {PoolClient,QueryResult} from 'pg';
import {pipeline} from 'node:stream/promises';
import {randomUUID} from 'node:crypto';
import type {Readable} from 'node:stream';
import {ipKeyGenerator,rateLimit} from 'express-rate-limit';
import {db,publicOrigin} from './request-auth';
import {digest,fileName,token} from './security';
import * as drive from './drive';
import * as storage from './storage';
import {attachmentDisposition} from './preview';
import {DavPropertyError,parseFind,parsePatch,reportProperties,propstat,emptyProperty,propertyKey,type Property,type FindRequest,type PatchOperation} from './dav-properties';

const rootPath='/api/webdav/';
const methods='OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL, COPY, MOVE, PROPPATCH, DELETE';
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
export function destination(value:string|undefined,origin:string){
  if(!value||value.length>8192||/[?#\\]/.test(value))throw new DavError(400);
  // Check the raw path before URL resolution can collapse encoded dot segments.
  const path=value.startsWith(origin+'/')?value.slice(origin.length):value;
  if(!path.startsWith(rootPath))throw new DavError(403);
  const parts=segments(path.slice(rootPath.length));
  if(!parts.length)throw new DavError(403);
  return parts;
}
export function precondition(match:string|undefined,none:string|undefined,tag:string|undefined){
  const has=(value:string)=>!!tag&&value.split(',').some(v=>v.trim()==='*'||v.trim()===tag);
  if((match!==undefined&&!has(match))||(none!==undefined&&has(none.replace(/W\//g,''))))throw new DavError(412);
}
// Only accept a single DAV timestamp assignment, with no external entities or nested markup.
export function davTimestamp(input:string){
  if(input.length>16384||input.includes('<!'))throw new DavError(400);
  const body=input.trim().replace(/^<\?xml[^?]*\?>\s*/,'');
  const root=/^<([a-zA-Z]+:)?propertyupdate\s+xmlns(?::([a-zA-Z]+))?=["']DAV:["']\s*>/.exec(body);
  if(!root||(root[1]??'')!==(root[2]?root[2]+':':''))throw new DavError(403);
  const prefix=root[1]??'';
  const tag=(name:string)=>'<'+prefix+name+'>';
  const end=(name:string)=>'</'+prefix+name+'>';
  const inner=body.slice(root[0].length).replace(/>\s+</g,'><').trim();
  const left=tag('set')+tag('prop')+tag('getlastmodified');
  const right=end('getlastmodified')+end('prop')+end('set')+end('propertyupdate');
  if(!inner.startsWith(left)||!inner.endsWith(right))throw new DavError(403);
  const value=inner.slice(left.length,-right.length).trim();
  const result=new Date(value);
  if(!Number.isFinite(result.getTime())||result.toUTCString()!==value)throw new DavError(400);
  return result;
}

async function confirm(tx:PoolClient,owner:string,root:Item,path:string[],expected?:Item){
  if(!await drive.liveItem(tx,owner,root.id))throw new DavError(404);
  const current=await resolve(owner,root,path,tx);
  if(current?.id!==expected?.id||current?.object_key!==expected?.object_key)throw new DavError(412);
}
type CopyItem=Item&{depth:number};
async function tree(q:PoolClient|typeof db,owner:string,id:string,recursive:boolean){
  const rows=(await q.query<CopyItem>(`WITH RECURSIVE subtree AS (
      SELECT id,owner_id,parent_id,name,kind,bytes,object_key,trashed_at,0 AS depth FROM drive_items WHERE owner_id=$1 AND id=$2 AND trashed_at IS NULL
      UNION ALL SELECT d.id,d.owner_id,d.parent_id,d.name,d.kind,d.bytes,d.object_key,d.trashed_at,t.depth+1
      FROM drive_items d JOIN subtree t ON d.parent_id=t.id WHERE d.owner_id=$1 AND d.trashed_at IS NULL AND $3 AND t.depth<64
    ) SELECT * FROM subtree ORDER BY depth,id LIMIT 257`,[owner,id,recursive])).rows;
  if(!rows.length)throw new DavError(404);
  if(rows.length>256||rows.some(r=>r.depth>=64))throw new DavError(507);
  return rows;
}
async function descends(tx:PoolClient,owner:string,id:string,ancestor:string){
  const result=await tx.query(`WITH RECURSIVE chain AS (
    SELECT id,parent_id FROM drive_items WHERE id=$1 AND owner_id=$2
    UNION SELECT p.id,p.parent_id FROM drive_items p JOIN chain c ON p.id=c.parent_id WHERE p.owner_id=$2
  ) SELECT 1 FROM chain WHERE id=$3`,[id,owner,ancestor]);
  return !!result.rowCount;
}
let collectionCopyActive=false;
async function copyTree(owner:string,root:Item,item:Item,parent:Item,name:string,existing:Item|undefined,
  recursive:boolean,guard:(tx:PoolClient)=>Promise<void>){
  if(collectionCopyActive)throw new DavError(503);
  collectionCopyActive=true;
  const sessions=new Map<string,string>();
  try{
    const snapshot=await accountTransaction(db,owner,async tx=>{
      await guard(tx);
      if(await descends(tx,owner,parent.id,item.id)||existing&&await descends(tx,owner,item.id,existing.id))throw new DavError(403);
      return tree(tx,owner,item.id,recursive);
    });
    const total=snapshot.reduce((n,row)=>n+BigInt(row.bytes),0n);
    if(total>512n*1024n*1024n)throw new DavError(507);
    for(const row of snapshot){
      if(row.kind!=='file'||!row.object_key)continue;
      const session=await storage.startUpload(db,owner,root.id,'Copy staging '+randomUUID(),Number(row.bytes),null,true);
      sessions.set(row.id,session.id);
      await recordVaultRequest(db,owner,row.name);
      const object=await storage.readObject(row.object_key);
      if(!object.Body)throw new DavError(404);
      await streamDavParts(object.Body as Readable,Number(row.bytes),storage.partBytes,
        (part,data)=>storage.putPart(db,owner,session.id,part,data,true));
    }
    await accountTransaction(db,owner,async tx=>{
      await guard(tx);
      const current=await tree(tx,owner,item.id,recursive);
      if(JSON.stringify(current)!==JSON.stringify(snapshot))throw new DavError(412);
      if(await descends(tx,owner,parent.id,item.id)||existing&&await descends(tx,owner,item.id,existing.id))throw new DavError(403);
      if(existing)await tx.query('UPDATE drive_items SET trashed_at=now() WHERE owner_id=$1 AND id=$2',[owner,existing.id]);
      const mapped=new Map<string,string>();
      for(const row of snapshot){
        const destParent=row.id===item.id?parent.id:mapped.get(row.parent_id??'');
        if(!destParent)throw new DavError(409);
        const destName=row.id===item.id?name:row.name;
        let target:string;
        if(row.kind==='folder'){
          target=(await tx.query<{id:string}>('INSERT INTO drive_items(owner_id,parent_id,name) VALUES($1,$2,$3) RETURNING id',[owner,destParent,destName])).rows[0].id;
        }else{
          const session=sessions.get(row.id);
          if(!session)throw new DavError(409);
          const updated=await tx.query('UPDATE upload_sessions SET parent_id=$1,name=$2 WHERE id=$3 AND owner_id=$4 AND internal_copy AND completed_item IS NULL',[destParent,destName,session,owner]);
          if(!updated.rowCount)throw new DavError(409);
          target=(await storage.finishUploadInTransaction(tx,owner,session,false,undefined,undefined,true)).id;
          await tx.query('DELETE FROM upload_sessions WHERE id=$1 AND owner_id=$2 AND internal_copy',[session,owner]);
        }
        mapped.set(row.id,target);
        await copyProperties(tx,owner,row.id,target);
      }
    });
  }catch(error){
    // If publication rolled back, completed storage objects still have their
    // original durable reservation. Cancel now or let expiry recover them.
    for(const id of sessions.values())await storage.cancelUpload(db,owner,id,true).catch(()=>{});
    throw error;
  }finally{collectionCopyActive=false;}
}
async function transfer(req:Request,owner:string,root:Item,path:string[],item:Item){
  const dest=destination(req.get('Destination'),publicOrigin);
  const parent=await resolve(owner,root,dest.slice(0,-1));
  if(parent?.kind!=='folder')throw new DavError(409);
  const existing=await resolve(owner,root,dest);
  const name=dest.at(-1)!;
  const overwrite=req.get('Overwrite')??'T';
  if(!['T','F'].includes(overwrite))throw new DavError(400);
  if(existing&&overwrite==='F')throw new DavError(412);
  if(existing?.id===item.id&&(req.method==='COPY'||name===item.name))throw new DavError(403);
  const depth=req.get('Depth')??'infinity';
  if(!['0','infinity'].includes(depth)||req.method==='MOVE'&&item.kind==='folder'&&depth!=='infinity')throw new DavError(400);
  const guard=async(tx:PoolClient)=>{
    await confirm(tx,owner,root,path,item);
    await confirm(tx,owner,root,dest.slice(0,-1),parent);
    await confirm(tx,owner,root,dest,existing);
  };
  if(req.method==='COPY'&&item.kind==='file'&&item.object_key&&(!existing||existing.kind==='file')){
    const session=await storage.startUpload(db,owner,parent.id,name,Number(item.bytes),existing?.id??null);
    try{
      await recordVaultRequest(db,owner,item.name);
      const object=await storage.readObject(item.object_key);
      if(!object.Body)throw new DavError(404);
      await streamDavParts(object.Body as Readable,Number(item.bytes),storage.partBytes,
        (n,data)=>storage.putPart(db,owner,session.id,n,data));
      await storage.finishUpload(db,owner,session.id,false,guard,(tx,target)=>copyProperties(tx,owner,item.id,target));
    }catch(error){await storage.cancelUpload(db,owner,session.id).catch(()=>{});throw error;}
  }else if(req.method==='COPY'){
    await copyTree(owner,root,item,parent,name,existing,depth==='infinity',guard);
  }else{
    await accountTransaction(db,owner,async tx=>{
      await guard(tx);
      if(item.kind==='folder'&&await descends(tx,owner,parent.id,item.id))throw new DavError(403);
      if(existing&&existing.id!==item.id&&await descends(tx,owner,item.id,existing.id))throw new DavError(403);
      if(existing&&existing.id!==item.id){
        await tx.query('UPDATE drive_items SET trashed_at=now() WHERE owner_id=$1 AND id=$2',[owner,existing.id]);
      }
      await drive.checkAvailableName(tx,owner,parent.id,name,item.id);
      await tx.query('UPDATE drive_items SET name=$1,parent_id=$2 WHERE id=$3 AND owner_id=$4',[name,parent.id,item.id,owner]);
    });
  }
  return existing?204:201;
}
function xml(value:string){return value.replace(/[<>&'"]/g,ch=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'}[ch]!));}
function etag(item:Item){return '"'+digest(item.object_key??item.id)+'"';}
function href(path:string[],folder:boolean){return rootPath+path.map(encodeURIComponent).join('/')+(folder&&path.length?'/':'');}
type ListingItem=Item&{modified_at?:Date;created_at?:Date};
function liveProperties(item:ListingItem):Property[]{
  const properties:Property[]=[];
  const add=(local:string,value:string)=>properties.push({uri:'DAV:',local,value:'<D:'+local+'>'+value+'</D:'+local+'>'});
  add('displayname',xml(item.name));add('resourcetype',item.kind==='folder'?'<D:collection/>':'');
  if(item.modified_at)add('getlastmodified',item.modified_at.toUTCString());
  if(item.created_at)add('creationdate',item.created_at.toISOString());
  add('getcontentlength',item.bytes);add('getetag',xml(etag(item)));
  if(item.kind==='file')add('getcontenttype','application/octet-stream');
  add('supportedlock','');add('lockdiscovery','');
  return properties;
}
async function deadProperties(owner:string,ids:string[]){
  const result=await db.query<{item_id:string|null;namespace:string;local_name:string;value:string}>(`WITH tally AS (
    SELECT coalesce(sum(octet_length(value)),0) AS bytes FROM webdav_properties WHERE owner_id=$1 AND item_id=ANY($2::uuid[])
  ) SELECT item_id,namespace,local_name,value FROM webdav_properties CROSS JOIN tally
    WHERE owner_id=$1 AND item_id=ANY($2::uuid[]) AND tally.bytes<=4194304
    UNION ALL SELECT NULL::uuid,'','','' FROM tally WHERE bytes>4194304`,[owner,ids]);
  const map=new Map<string,Property[]>();
  for(const row of result.rows){
    if(!row.item_id)throw new DavError(507);
    const list=map.get(row.item_id)??[];
    list.push({uri:row.namespace,local:row.local_name,value:row.value});map.set(row.item_id,list);
  }
  return map;
}
function response(path:string[],item:ListingItem,request:FindRequest,dead:Property[]){
  return '<D:response><D:href>'+xml(href(path,item.kind==='folder'))+'</D:href>'+
    reportProperties(request,[...liveProperties(item),...dead])+'</D:response>';
}
function patchStatus(operations:PatchOperation[],failure?:{index:number;status:number}){
  const grouped=new Map<number,string[]>();
  for(const [index,op] of operations.entries()){
    const status=failure?(failure.index===index?failure.status:424):200;
    const properties=grouped.get(status)??[];
    properties.push(emptyProperty(op.name));grouped.set(status,properties);
  }
  return [...grouped].map(([status,values])=>propstat(values,status)).join('');
}
async function patchProperties(owner:string,root:Item,path:string[],item:Item,operations:PatchOperation[]){
  return accountTransaction(db,owner,async tx=>{
    await confirm(tx,owner,root,path,item);
    const old=await tx.query<{namespace:string;local_name:string;value:string}>(
      'SELECT namespace,local_name,value FROM webdav_properties WHERE owner_id=$1 AND item_id=$2',[owner,item.id]);
    const planned=new Map<string,Property>(old.rows.map(row=>{
      const prop={uri:row.namespace,local:row.local_name,value:row.value};return [propertyKey(prop),prop];
    }));
    let modified:Date|undefined;
    for(const [index,op] of operations.entries()){
      if(op.name.uri==='DAV:'){
        if(op.name.local!=='getlastmodified'||op.operation!=='set')return patchStatus(operations,{index,status:403});
        const text=op.text?.trim()??'';
        const date=new Date(text);
        if(!Number.isFinite(date.getTime())||date.toUTCString()!==text)return patchStatus(operations,{index,status:409});
        modified=date;continue;
      }
      const key=propertyKey(op.name);
      if(op.operation==='remove')planned.delete(key);
      else planned.set(key,{...op.name,value:op.value});
      if(planned.size>64||[...planned.values()].reduce((n,p)=>n+Buffer.byteLength(p.value),0)>65536)
        return patchStatus(operations,{index,status:507});
    }
    // Validate the full patch first. The account lock and transaction make a
    // multi-property update atomic, including timestamp compatibility writes.
    await tx.query('DELETE FROM webdav_properties WHERE owner_id=$1 AND item_id=$2',[owner,item.id]);
    for(const prop of planned.values())await tx.query(
      'INSERT INTO webdav_properties(owner_id,item_id,namespace,local_name,value) VALUES($1,$2,$3,$4,$5)',
      [owner,item.id,prop.uri,prop.local,prop.value]);
    if(modified)await tx.query('UPDATE drive_items SET modified_at=$1 WHERE owner_id=$2 AND id=$3',[modified,owner,item.id]);
    return patchStatus(operations);
  });
}
async function copyProperties(tx:PoolClient,owner:string,source:string,target:string){
  await tx.query('DELETE FROM webdav_properties WHERE owner_id=$1 AND item_id=$2',[owner,target]);
  await tx.query(`INSERT INTO webdav_properties(owner_id,item_id,namespace,local_name,value)
    SELECT owner_id,$3,namespace,local_name,value FROM webdav_properties WHERE owner_id=$1 AND item_id=$2`,[owner,source,target]);
}
export async function davCredentials(owner:string){
  return (await db.query('SELECT id,label,strict_case AS "strictCase",expires_at AS "expiresAt" FROM webdav_credentials WHERE owner_id=$1 AND expires_at>now() ORDER BY expires_at',[owner])).rows;
}
export async function createDavCredential(owner:string,label:unknown,strictCase:unknown=false){
  if(typeof strictCase!=='boolean')throw new BadRequestException('Choose a valid filename matching mode.');
  if(typeof label!=='string'||!label.trim()||label.length>80||/[\u0000-\u001f]/.test(label))throw new BadRequestException('Enter a device label.');
  const existing=(await drive.listItems(db,owner,null)).find(row=>row.name.toLowerCase()==='photos auto-upload');
  let folder=existing;
  if(!folder)folder=await drive.createFolder(db,owner,null,'Photos auto-upload');
  if(folder.kind!=='folder')throw new ConflictException('Rename the existing Photos auto-upload file first.');
  const raw=token();
  const row=await db.query('INSERT INTO webdav_credentials(token_hash,owner_id,folder_id,label,strict_case,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval \'90 days\') RETURNING id,strict_case AS "strictCase",expires_at AS "expiresAt"',[digest(raw),owner,folder.id,label.trim(),strictCase]);
  return {...row.rows[0],appPassword:raw};
}
async function authenticate(req:Request){
  const header=req.get('Authorization')??'';
  if(!/^Basic [A-Za-z0-9+/=]{1,1024}$/i.test(header))throw new DavError(401);
  const decoded=Buffer.from(header.slice(6),'base64').toString('utf8');
  const colon=decoded.indexOf(':');
  const user=decoded.slice(0,colon).toLowerCase(),secret=decoded.slice(colon+1);
  if(colon<1||!/^[-_A-Za-z0-9]{43}$/.test(secret))throw new DavError(401);
  const found=await db.query<{owner_id:string;folder_id:string;strict_case:boolean}>(`SELECT c.owner_id,c.folder_id,c.strict_case FROM webdav_credentials c
    JOIN users u ON u.id=c.owner_id WHERE u.email=$1 AND c.token_hash=$2 AND c.expires_at>now()`,[user,digest(secret)]);
  if(!found.rowCount)throw new DavError(401);
  return found.rows[0];
}
async function resolve(owner:string,folder:Item&{davCaseSensitive?:boolean},path:string[],database:PoolClient|typeof db=db):Promise<Item|undefined>{
  let current:Item|undefined=folder;
  for(const name of path){
    if(!current||current.kind!=='folder')return undefined;
    const child:QueryResult<{id:string}>=await database.query<{id:string}>('SELECT id FROM drive_items WHERE owner_id=$1 AND parent_id=$2 AND lower(name)=lower($3) AND (NOT $4::boolean OR name=$3) AND trashed_at IS NULL',[owner,current.id,name,folder.davCaseSensitive??false]);
    if(!child.rows[0])return undefined;
    current=await drive.liveItem(database,owner,child.rows[0].id)??undefined;
  }
  return current;
}
async function upload(req:Request,owner:string,parent:Item,name:string,item:Item|undefined,root:Item,path:string[]){
  const declared=req.get('Content-Length');
  const encoding=req.get('Transfer-Encoding');
  if(item?.kind==='folder')throw new DavError(405);
  const commit=async(source:AsyncIterable<Uint8Array>,size:number)=>{
    const session=await storage.startUpload(db,owner,parent.id,name,size,item?.id??null);
    try{
      await streamDavParts(source,size,storage.partBytes,(part,buffer)=>storage.putPart(db,owner,session.id,part,buffer));
      await storage.finishUpload(db,owner,session.id,false,async tx=>{
        await confirm(tx,owner,root,path.slice(0,-1),parent);
        await confirm(tx,owner,root,path,item);
      });
      return '"'+digest(session.id)+'"';
    }catch(error){await storage.cancelUpload(db,owner,session.id).catch(()=>{});throw error instanceof DavLengthError?new DavError(400):error;}
  };
  if(encoding){
    if(declared!==undefined||encoding.toLowerCase()!=='chunked')throw new DavError(400);
    const account=await db.query('SELECT greatest(0,quota_bytes-used_bytes) AS remaining FROM users WHERE id=$1',[owner]);
    try{return await withDavSpool(req.iterator({destroyOnReturn:false}),Number(account.rows[0]?.remaining??0),commit);}
    catch(error){if(error instanceof DavSpoolError)throw new DavError(error.status);throw error;}
  }
  const size=Number(declared??'0');
  if((declared!==undefined&&!/^\d+$/.test(declared))||!Number.isSafeInteger(size)||size>storage.partBytes*10000)throw new DavError(400);
  return commit(req.iterator({destroyOnReturn:false}),size);
}

async function smallBody(req:Request){
  const parts:Buffer[]=[];
  let read=0;for await(const chunk of req.iterator({destroyOnReturn:false})){read+=chunk.length;if(read>16384)throw new DavError(413);parts.push(chunk);}
  try{return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));}catch{throw new DavError(400);}
}
export async function webdav(req:Request,res:Response){
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'DAV':'1','Allow':methods});
  try{
    if(!publicOrigin.startsWith('https://')&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicOrigin))throw new DavError(403);
    if(req.get('Origin')&&req.get('Origin')!==publicOrigin)throw new DavError(403);
    if(req.method==='OPTIONS'){res.status(204).end();return;}
    const identity=await authenticate(req);
    const owner=identity.owner_id;
    const root=await drive.liveItem(db,owner,identity.folder_id);
    if(!root||root.kind!=='folder')throw new DavError(404);
    const folder={...root,davCaseSensitive:identity.strict_case};
    const path=segments(req.path),item=await resolve(owner,folder,path);
    if(req.method==='PROPFIND'){
      const search=parseFind(await smallBody(req));
      if(!item)throw new DavError(404);
      const depth=req.get('Depth')??'infinity';
      if(!['0','1'].includes(depth))throw new DavError(403);
      let listings: {path:string[];item:ListingItem}[]=[{path,item}];
      if(depth==='1'&&item.kind==='folder'){
        const children=await db.query<ListingItem>('SELECT id,owner_id,parent_id,name,kind,bytes,object_key,trashed_at,modified_at,created_at FROM drive_items WHERE owner_id=$1 AND parent_id=$2 AND trashed_at IS NULL ORDER BY lower(name),id LIMIT 5001',[owner,item.id]);
        if(children.rows.length>5000)throw new DavError(507);
        listings=listings.concat(children.rows.map(child=>({path:[...path,child.name],item:child})));
      }
      const dead=await deadProperties(owner,listings.map(row=>row.item.id));
      const body=listings.map(row=>response(row.path,row.item,search,dead.get(row.item.id)??[])).join('');
      if(Buffer.byteLength(body)>8388608)throw new DavError(507);
      res.status(207).type('application/xml').send('<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">'+body+'</D:multistatus>');return;
    }
    if(req.method==='GET'||req.method==='HEAD'){
      if(!item||item.kind!=='file'||!item.object_key)throw new DavError(404);
      const size=Number(item.bytes);
      res.set({'ETag':etag(item),'Accept-Ranges':'bytes','Content-Type':'application/octet-stream','Content-Disposition':attachmentDisposition(item.name)});
      precondition(req.get('If-Match'),undefined,etag(item));
      try{precondition(undefined,req.get('If-None-Match'),etag(item));}
      catch{res.status(304).end();return;}
      let range;
      try{range=byteRange(req.get('If-Range')&&req.get('If-Range')!==etag(item)?undefined:req.get('Range'),size);}catch{res.set('Content-Range','bytes */'+size);throw new DavError(416);}
      if(range)res.status(206).set({'Content-Range':`bytes ${range.start}-${range.end}/${size}`,'Content-Length':String(range.end-range.start+1)});
      else res.set('Content-Length',String(size));
      if(req.method==='HEAD'){res.end();return;}
      await recordVaultRequest(db,owner,item.name);
      const object=await storage.readObject(item.object_key,range?`bytes=${range.start}-${range.end}`:undefined);
      if(!object.Body)throw new DavError(404);
      await pipeline(object.Body as Readable,res);return;
    }
    if(!path.length&&req.method!=='PROPPATCH')throw new DavError(405);
    precondition(req.get('If-Match'),req.get('If-None-Match'),item?etag(item):undefined);
    if(req.method==='COPY'||req.method==='MOVE'){
      if(!item)throw new DavError(404);
      res.status(await transfer(req,owner,folder,path,item)).end();return;
    }
    if(req.method==='PROPPATCH'){
      if(!item)throw new DavError(404);
      const result=await patchProperties(owner,folder,path,item,parsePatch(await smallBody(req)));
      res.status(207).type('application/xml').send('<D:multistatus xmlns:D="DAV:"><D:response><D:href>'+xml(href(path,item.kind==='folder'))+'</D:href>'+result+'</D:response></D:multistatus>');return;
    }
    if(req.method==='DELETE'){
      if(!item)throw new DavError(404);
      await accountTransaction(db,owner,async tx=>{
        await confirm(tx,owner,folder,path,item);
        await tx.query('UPDATE drive_items SET trashed_at=now() WHERE owner_id=$1 AND id=$2',[owner,item.id]);
      });
      res.status(204).end();return;
    }
    const parent=await resolve(owner,folder,path.slice(0,-1));
    if(!parent||parent.kind!=='folder')throw new DavError(409);
    const name=path.at(-1)!;
    if(req.method==='MKCOL'){
      if((await smallBody(req)).trim())throw new DavError(415);
      if(item)throw new DavError(405);
      await drive.createFolder(db,owner,parent.id,name);res.status(201).end();return;
    }
    if(req.method==='PUT'){const tag=await upload(req,owner,parent,name,item,folder,path);res.set('ETag',tag);res.status(item?204:201).end();return;}
    throw new DavError(405);
  }catch(error){
    if(res.headersSent){res.destroy();return;}
    res.removeHeader('Content-Length');
    const status=error instanceof DavError||error instanceof DavPropertyError?error.status:error instanceof HttpException?error.getStatus():503;
    if(!req.complete)res.set('Connection','close');
    if(status===401)res.set('WWW-Authenticate','Basic realm="BharatBox photo upload"');
    res.status(status).end();
  }
}
