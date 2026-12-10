import { HttpException, HttpStatus } from '@nestjs/common';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';

const currentPasswordVersion = 'scrypt-v1';
const currentPasswordOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 ** 2 };
const legacyPasswordOptions = { N: 2 ** 14, r: 8, p: 1 };

function derivePassword(password: string, salt: string, legacy = false) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, legacy ? legacyPasswordOptions : currentPasswordOptions, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function token() {
  return randomBytes(32).toString('base64url');
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export async function hashPassword(password: string) {
  const salt = token();
  const key = await derivePassword(password, salt);
  return [currentPasswordVersion, salt, key.toString('hex')].join('.');
}

export function passwordNeedsRehash(stored: string) {
  return !stored.startsWith(currentPasswordVersion + '.');
}

export async function verifyPassword(password: string, stored: string) {
  const legacy = passwordNeedsRehash(stored);
  const fields = stored.split('.');
  const [salt, key] = legacy ? fields : fields.slice(1);
  if (fields.length !== (legacy ? 2 : 3) || !/^[A-Za-z0-9_-]{43}$/.test(salt ?? '') ||
      !/^[0-9a-f]{128}$/.test(key ?? '')) return false;
  const candidate = await derivePassword(password, salt, legacy);
  return timingSafeEqual(candidate, Buffer.from(key, 'hex'));
}

export function fileName(value: unknown) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFC').trim();
  if (!name || name === '.' || name === '..' || Buffer.byteLength(name) > 255) return null;
  if (/[\\/\u0000-\u001f\u007f]/u.test(name)) return null;
  return name;
}

const minute = 60_000;
const accountLoginWindow = 5 * minute;
let activeAccountWindow = -1;
const accountAttempts = new Map<string, number>();

function authRateLimit(limit: number) {
  return rateLimit({
    windowMs: minute,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: req => req.method !== 'POST',
    keyGenerator: req => ipKeyGenerator(req.socket.remoteAddress ?? 'unknown'),
  });
}

export const loginRateLimit = authRateLimit(120);
export const signupRateLimit = authRateLimit(30);
export const mfaRateLimit = authRateLimit(60);

export function enforceAccountLoginLimit(email: string) {
  const window = Math.floor(Date.now() / accountLoginWindow);
  if (window !== activeAccountWindow) {
    accountAttempts.clear();
    activeAccountWindow = window;
  }
  const account = digest(email);
  const attempts = accountAttempts.get(account) ?? 0;
  if (attempts >= 10) throw new HttpException('Too many attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
  accountAttempts.set(account, attempts + 1);
}
