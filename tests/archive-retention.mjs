// Run in the disposable CI API container. Temporary tables shadow real tables;
// never modify the application's rows, even if a developer invokes this locally.
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {retain,pruneArchive,confirmExport} from './dist/maintenance.js';
(async()=>{
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  const tx=await pool.connect();
  try{
    await tx.query('BEGIN');
    for(const name of ['activity_policy','activity_archive','account_activity']){
      await tx.query('CREATE TEMP TABLE '+name+' (LIKE public.'+name+' INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING IDENTITY) ON COMMIT DROP');
    }
    const owner='00000000-0000-4000-8000-000000000001';
    await tx.query("INSERT INTO account_activity(owner_id,category,operation,recorded_at) SELECT $1,'fixture','INSERT',now()-interval '60 days' FROM generate_series(1,102)",[owner]);
    await tx.query("INSERT INTO activity_policy(singleton,days,keep_count) VALUES(true,30,100)");
    await retain(tx);
    assert.equal((await tx.query('SELECT count(*)::int AS count FROM activity_archive')).rows[0].count,102);
    await tx.query("UPDATE activity_policy SET prune_days=1,prune_count=100");
    await tx.query("UPDATE activity_archive SET archived_at=now()-interval '3 days'");
    assert.equal((await pruneArchive(tx)).rowCount,0,'unexported records must survive both limits');
    await confirmExport(tx,['1','3']);
    assert.equal((await pruneArchive(tx)).rowCount,2);
    assert.equal((await tx.query('SELECT count(*)::int AS count FROM activity_archive')).rows[0].count,100);
    assert.equal((await tx.query('SELECT count(*)::int AS count FROM activity_archive WHERE sequence=2')).rows[0].count,1);
    await tx.query('ROLLBACK');
    console.log('PASS isolated PostgreSQL archival, exact export confirmation and protected retention');
  }finally{tx.release();await pool.end();}
})().catch(()=>{console.error('Retention database fixture failed');process.exitCode=1;});
