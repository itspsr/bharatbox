import type {Pool} from 'pg';

/** Record an authenticated envelope download request, never a client-side decrypt. */
export async function recordVaultRequest(db:Pick<Pool,'query'>,owner:string,name:string){
  if(!/\.bbvault$/i.test(name))return;
  // The name is only used to classify the request and is not persisted.
  await db.query("INSERT INTO account_activity(owner_id,category,operation) VALUES($1,'vault_envelope','DOWNLOAD_REQUEST')",[owner]);
}
