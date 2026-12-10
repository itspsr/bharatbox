import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import {
  decryptTotpSecret, encryptTotpSecret, generateTotpSecret, matchingTotpStep, totpEncryptionReady,
} from '../apps/api/src/mfa';

test('TOTP validates the six-digit form of RFC 6238 SHA-1 vectors and the clock window', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const vectors = [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ] as const;
  for (const [seconds, code] of vectors) {
    assert.equal(matchingTotpStep(secret, code, seconds * 1000), Math.floor(seconds / 30));
  }
  assert.equal(matchingTotpStep(secret, '287082', 89_000), 1);
  assert.equal(matchingTotpStep(secret, '287082', 120_000), null);
  assert.equal(matchingTotpStep(secret, '94287082', 59_000), null);
});

test('TOTP secret encryption authenticates ciphertext and rejects an invalid or different key', () => {
  const savedKey = process.env.AUTH_ENCRYPTION_KEY;
  try {
    delete process.env.AUTH_ENCRYPTION_KEY;
    assert.equal(totpEncryptionReady(), false);
    process.env.AUTH_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    assert.equal(totpEncryptionReady(), true);
    const secret = generateTotpSecret();
    assert.match(secret, /^[A-Z2-7]{32}$/);
    const encrypted = encryptTotpSecret(secret);
    assert.equal(decryptTotpSecret(encrypted), secret);
    assert.notEqual(encrypted, encryptTotpSecret(secret));
    const replacement = encrypted.endsWith('a') ? 'b' : 'a';
    assert.throws(() => decryptTotpSecret(encrypted.slice(0, -1) + replacement));
    process.env.AUTH_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    assert.throws(() => decryptTotpSecret(encrypted));
  } finally {
    if (savedKey === undefined) delete process.env.AUTH_ENCRYPTION_KEY;
    else process.env.AUTH_ENCRYPTION_KEY = savedKey;
  }
});
