import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visibleNotes,rejectPending,resolveRejected,syncable,type Note,type PendingNote,type NotesWorkspace} from '../apps/web/app/notes-store';

const old:Note={id:'fixture',revision:2,title:'Original',blocks:[],tags:[],pinned:false,updatedAt:'2026-01-01'};
const rename:PendingNote={id:old.id,operation:'change',revision:2,input:{...old,title:'Renamed'},editedAt:'2026-01-02'};
test('reject create, rename and delete without losing the local draft or overwriting server state',()=>{
  for(const operation of [rename,{...rename,input:null},{...rename,id:'new',revision:0}]){
    const state:NotesWorkspace={saved:[old],pending:[operation]};
    const failed=rejectPending(state,operation);
    assert.deepEqual(visibleNotes(failed),[old]);
    assert.deepEqual(failed.pending[0].input,operation.input);
    assert.equal(syncable(failed.pending[0]),false);
    const retry=resolveRejected(failed,operation,true);
    assert.equal(syncable(retry.pending[0]),true);
    assert.equal(retry.pending[0].revision,operation.revision);
    assert.deepEqual(resolveRejected(failed,operation,false),{saved:[old],pending:[]});
  }
});
test('late rejection cannot roll back a newer local operation',()=>{
  const newer={...rename,operation:'newer'};
  const state={saved:[old],pending:[newer]};
  assert.equal(rejectPending(state,rename),state);
  assert.equal(visibleNotes(state)[0].title,'Renamed');
});
