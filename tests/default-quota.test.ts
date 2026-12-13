import test from 'node:test';
import assert from 'node:assert/strict';
import { signupQuota } from '../apps/api/src/admin';

test('signup quotas use whole GiB within Postgres bigint bounds', () => {
  assert.equal(signupQuota(), '1073741824');
  assert.equal(signupQuota('100'), '107374182400');
  for (const bad of ['0', '-1', '1.5', '8589934592', '10GB']) {
    assert.throws(() => signupQuota(bad));
  }
});
