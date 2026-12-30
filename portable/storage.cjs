/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const path=require('node:path')

function verifyVolume(root,expected){
 if(!expected)return
 if(!/^[0-9a-f]{32}$/.test(expected))throw Error('BB_STORAGE')
 const parent=path.dirname(path.resolve(root)),marker=path.join(parent,'.bharatbox-drive.json')
 const entry=fs.lstatSync(marker)
 if(!entry.isFile()||entry.isSymbolicLink()||entry.size>512)throw Error('BB_STORAGE')
 const identity=JSON.parse(fs.readFileSync(marker,'utf8'))
 if(Object.keys(identity).length!==1||identity.portable!==expected)throw Error('BB_STORAGE')
}

function storageGuard(root,expected){
 const first=fs.lstatSync(root,{bigint:true})
 const direct=fs.realpathSync(root)
 if(!first.isDirectory()||first.isSymbolicLink())throw Error('BB_STORAGE')
 function check(){
  verifyVolume(root,expected)
  const current=fs.lstatSync(root,{bigint:true})
  if(!current.isDirectory()||current.isSymbolicLink()||current.dev!==first.dev||current.ino!==first.ino||fs.realpathSync(root)!==direct)throw Error('BB_STORAGE')
 }
 return {check,available(){try{check();return true}catch{return false}}}
}

// Hash with a bounded buffer and reject links, special files, and replacement
// between lstat/open. Files with hash-shaped names are not trusted implicitly.
function hashFile(file,hash){
 const expected=fs.lstatSync(file,{bigint:true})
 if(!expected.isFile()||expected.isSymbolicLink())throw Error('BB_STORAGE')
 const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0))
 try{
  const actual=fs.fstatSync(fd,{bigint:true})
  if(actual.dev!==expected.dev||actual.ino!==expected.ino||!actual.isFile())throw Error('BB_STORAGE')
  const buffer=Buffer.allocUnsafe(1024*1024)
  let size=0,count
  while((count=fs.readSync(fd,buffer,0,buffer.length,null))!==0){hash.update(buffer.subarray(0,count));size+=count}
  const after=fs.fstatSync(fd,{bigint:true}),path=fs.lstatSync(file,{bigint:true})
  if(after.size!==BigInt(size)||after.mtimeNs!==actual.mtimeNs||path.dev!==actual.dev||path.ino!==actual.ino)throw Error('BB_STORAGE')
  return size
 }finally{fs.closeSync(fd)}
}
function verifiedFile(file,size,expected){
 try{
  const hash=createHash('sha256')
  return hashFile(file,hash)===size&&hash.digest('hex')===expected
 }catch{return false}
}
// Write at the expected offset and flush each acknowledged chunk. If a write
// is interrupted, the caller must reopen the transfer and hash the actual prefix.
function writeChunk(file,offset,bytes){
 const noFollow=fs.constants.O_NOFOLLOW||0
 const before=offset?fs.lstatSync(file,{bigint:true}):null
 if(before&&(!before.isFile()||before.isSymbolicLink()||before.size!==BigInt(offset)))throw Error('BB_STORAGE')
 const fd=fs.openSync(file,fs.constants.O_WRONLY|noFollow|(offset?0:fs.constants.O_CREAT|fs.constants.O_EXCL),0o600)
 try{
  const stat=fs.fstatSync(fd,{bigint:true})
  if(!stat.isFile()||stat.size!==BigInt(offset)||(before&&(stat.dev!==before.dev||stat.ino!==before.ino)))throw Error('BB_STORAGE')
  let written=0
  while(written<bytes.length){
   const n=fs.writeSync(fd,bytes,written,bytes.length-written,offset+written)
   if(n<=0)throw Error('Short write')
   written+=n
  }
  fs.fsyncSync(fd)
 }finally{fs.closeSync(fd)}
}
function flushDirectory(root){
 if(process.platform==='win32')return // Node does not expose a directory flush on Windows.
 const fd=fs.openSync(root,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY)
 try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
}
module.exports={storageGuard,verifyVolume,hashFile,verifiedFile,writeChunk,flushDirectory}
