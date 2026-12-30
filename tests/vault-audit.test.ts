import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Pool} from 'pg';
import {recordVaultRequest} from '../apps/api/src/vault-audit';

test('Vault envelope audit logs account and action, not filenames or local decrypt claims',async()=>{
  const calls:unknown[][]=[];
  const db={query:async(...args:unknown[])=>{calls.push(args);return {rows:[],rowCount:1};}} as unknown as Pick<Pool,'query'>;
  await recordVaultRequest(db,'fixture-account','ordinary.txt');
  await recordVaultRequest(db,'fixture-account','private-name.BBVAULT');
  assert.equal(calls.length,1);
  assert.match(String(calls[0][0]),/DOWNLOAD_REQUEST/);
  assert.deepEqual(calls[0][1],['fixture-account']);
  assert.doesNotMatch(JSON.stringify(calls),/private-name/);
});
