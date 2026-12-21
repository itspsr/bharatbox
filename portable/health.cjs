/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')

function schemaReady(db){
 // Preparing all projections catches a partially upgraded database, even if its
 // version marker and SQLite's low-level integrity check both look correct.
 for(const columns of ['hash,name,size,added FROM photos','id,name,size,sha,updated FROM pending',
   'hash FROM trash','id,revision,data FROM desk','name,hash FROM search']){
  db.prepare('SELECT '+columns+' LIMIT 0').all()
 }
}

function readiness(db,root,startup=false,io=fs){
 try{
  if(!db.prepare('SELECT 1 FROM schema_history WHERE version=3').get())return 'BB_SCHEMA'
  if(startup)schemaReady(db)
 }catch{return 'BB_SCHEMA'}
 try{
  const space=io.statfsSync(root)
  if(space.bavail*space.bsize<16*1024*1024)return 'BB_LOW_SPACE'
  io.accessSync(root,fs.constants.W_OK|fs.constants.R_OK)
  if(startup){
   const name=path.join(root,'.probe-'+randomUUID())
   const fd=io.openSync(name,'wx',0o600)
   try{io.writeFileSync(fd,'ok');io.fsyncSync(fd)}
   finally{try{io.closeSync(fd)}finally{io.unlinkSync(name)}}
  }
  return null
 }catch{return 'BB_STORAGE'}
}
module.exports={readiness,schemaReady}
