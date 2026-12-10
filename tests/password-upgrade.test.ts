import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { test } from 'node:test';
import { hashPassword, passwordNeedsRehash, token, verifyPassword } from '../apps/api/src/security';

test('updated password hashing preserves existing accounts and marks legacy credentials for upgrade', async () => {
  const password = token();
  const oldSalt = token();
  const oldHash = oldSalt + '.' + scryptSync(password, oldSalt, 64).toString('hex');
  assert.equal(await verifyPassword(password, oldHash), true);
  assert.equal(passwordNeedsRehash(oldHash), true);

  const replacement = await hashPassword(password);
  assert.equal(passwordNeedsRehash(replacement), false);
  assert.equal(await verifyPassword(password, replacement), true);
  assert.equal(await verifyPassword(password, replacement + '.unrecognized'), false);
});
