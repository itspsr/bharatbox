import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const secretSize = 20;
const stepMilliseconds = 30_000;
const associatedData = Buffer.from('BharatBox TOTP secret v1', 'utf8');

function encryptionKey() {
  const value = process.env.AUTH_ENCRYPTION_KEY;
  if (!value || !/^[0-9a-f]{64}$/i.test(value)) return null;
  return Buffer.from(value, 'hex');
}

export function totpEncryptionReady() {
  return encryptionKey() !== null;
}

export function generateTotpSecret() {
  let result = '';
  let bits = 0;
  let pending = 0;
  for (const byte of randomBytes(secretSize)) {
    pending = (pending << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(pending >> bits) & 31];
    }
  }
  return result;
}

function decodeSecret(secret: string) {
  if (!/^[A-Z2-7]{32}$/.test(secret)) throw new Error('Invalid TOTP secret');
  const result = Buffer.alloc(secretSize);
  let bits = 0;
  let pending = 0;
  let index = 0;
  for (const character of secret) {
    pending = (pending << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      result[index++] = (pending >> bits) & 255;
    }
  }
  return result;
}

function codeAtStep(key: Buffer, step: number) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', key).update(message).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return Buffer.from(String(value).padStart(6, '0'), 'ascii');
}

export function matchingTotpStep(secret: string, code: string, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const key = decodeSecret(secret);
  const current = Math.floor(now / stepMilliseconds);
  const actual = Buffer.from(code, 'ascii');
  for (const step of [current, current - 1, current + 1]) {
    if (step >= 0 && timingSafeEqual(actual, codeAtStep(key, step))) return step;
  }
  return null;
}

export function encryptTotpSecret(secret: string) {
  decodeSecret(secret);
  const key = encryptionKey();
  if (!key) throw new Error('AUTH_ENCRYPTION_KEY is required for TOTP');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(associatedData);
  const encrypted = Buffer.concat([cipher.update(secret, 'ascii'), cipher.final()]);
  return ['v1', nonce.toString('hex'), cipher.getAuthTag().toString('hex'), encrypted.toString('hex')].join('.');
}

export function decryptTotpSecret(encrypted: string) {
  const key = encryptionKey();
  if (!key) throw new Error('AUTH_ENCRYPTION_KEY is required for TOTP');
  if (!/^v1\.[0-9a-f]{24}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(encrypted)) {
    throw new Error('Invalid encrypted TOTP secret');
  }
  const [, nonce, tag, ciphertext] = encrypted.split('.');
  const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'hex'));
  cipher.setAAD(associatedData);
  cipher.setAuthTag(Buffer.from(tag, 'hex'));
  const secret = Buffer.concat([cipher.update(Buffer.from(ciphertext, 'hex')), cipher.final()]).toString('ascii');
  decodeSecret(secret);
  return secret;
}
