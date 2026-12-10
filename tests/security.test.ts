import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digest, fileName, hashPassword, token, verifyPassword } from '../apps/api/src/security';

test('password hashes use independent salts and verify only the matching password', async () => {
  const password = 'sample test passphrase';
  const stored = await hashPassword(password);
  assert.notEqual(stored, await hashPassword(password));
  assert.equal(await verifyPassword(password, stored), true);
  assert.equal(await verifyPassword('different password', stored), false);
  assert.equal(await verifyPassword(password, 'invalid'), false);
});

test('session tokens are URL safe and hash consistently', () => {
  const first = token();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, token());
  assert.equal(digest(first), digest(first));
});

test('folder names support Hindi and reject separators and control characters', () => {
  assert.equal(fileName('  दस्तावेज़  '), 'दस्तावेज़'.normalize('NFC'));
  for (const invalid of ['', '..', 'a/b', 'a\\b', 'a\u0000b', 'é'.repeat(128)]) {
    assert.equal(fileName(invalid), null);
  }
});
