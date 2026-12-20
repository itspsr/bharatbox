/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs')
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const {schemaReady}=require('./health.cjs')
const schema=`
CREATE TABLE IF NOT EXISTS photos(hash TEXT PRIMARY KEY,name TEXT,size INTEGER,added INTEGER);
CREATE TABLE IF NOT EXISTS pending(id TEXT PRIMARY KEY,name TEXT,size INTEGER,sha TEXT,updated INTEGER);
CREATE TABLE IF NOT EXISTS trash(hash TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS desk(id INTEGER PRIMARY KEY,revision INTEGER,data TEXT);
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(name,hash UNINDEXED);
CREATE TABLE IF NOT EXISTS schema_history(version INTEGER PRIMARY KEY,applied INTEGER);
`
function migrate(root,{dry=false,verify=()=>{}}={}){
 const file=path.join(root,'photos.sqlite')
 const exists=fs.existsSync(file)
 if(!exists&&dry)return {action:'initialize'}
 if(fs.lstatSync(file,{throwIfNoEntry:false})?.isSymbolicLink())throw Error('BB_LINK')
 const db=new DatabaseSync(file,{readOnly:dry})
 try{
  db.exec('PRAGMA trusted_schema=OFF;PRAGMA busy_timeout=5000;')
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('BB_INTEGRITY')
  const current=db.prepare('PRAGMA user_version').get().user_version
  if(current>3)throw Error('BB_NEWER')
  if(current===3){
   schemaReady(db)
   if(!db.prepare('SELECT 1 FROM schema_history WHERE version=3').get())throw Error('BB_SCHEMA')
   if(dry){db.close();return {action:'unchanged'}}
   return db
  }
  if(exists&&db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table'").get().n){
   const cols=db.prepare('PRAGMA table_info(photos)').all().map(x=>x.name)
   if(!['hash','name','size','added'].every(x=>cols.includes(x)))throw Error('BB_SCHEMA')
  }
  if(dry){db.close();return {action:'upgrade',from:current,to:3}}
  if(exists){
   const dir=fs.mkdtempSync(path.join(root,'before-v3-'))
   db.prepare('VACUUM INTO ?').run(path.join(dir,'photos.sqlite'))
   const snapshot=new DatabaseSync(path.join(dir,'photos.sqlite'),{readOnly:true})
   try{if(snapshot.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('BB_SNAPSHOT')}
   finally{snapshot.close()}
  }
  db.exec('BEGIN IMMEDIATE')
  try{
   db.exec(schema)
   db.exec('CREATE TEMP TABLE known(hash TEXT PRIMARY KEY); INSERT OR IGNORE INTO known SELECT hash FROM search; INSERT INTO search(name,hash) SELECT name,hash FROM photos WHERE hash NOT IN (SELECT hash FROM known);DROP TABLE known;')
   db.prepare('INSERT INTO schema_history VALUES(3,?)').run(Date.now())
   schemaReady(db)
   verify(db)
   db.exec('PRAGMA user_version=3; COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  return db
 }catch(e){db.close();throw e}
}
module.exports=migrate
