import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export function token() {
  return randomBytes(32).toString('base64url');
}

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export async function hashPassword(password: string) {
  const salt = token();
  const key = await derive(password, salt, 64) as Buffer;
  return salt + '.' + key.toString('hex');
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split('.');
  if (!salt || !key || !/^[0-9a-f]{128}$/.test(key)) return false;
  const candidate = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(candidate, Buffer.from(key, 'hex'));
}

export function fileName(value: unknown) {
  if (typeof value !== 'string') return null;
  const name = value.normalize('NFC').trim();
  if (!name || name === '.' || name === '..' || Buffer.byteLength(name) > 255) return null;
  if (/[\\/\u0000-\u001f\u007f]/u.test(name)) return null;
  return name;
}
