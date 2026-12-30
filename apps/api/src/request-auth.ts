import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { Pool } from 'pg';
import { digest } from './security';

export const db = new Pool({ connectionString: process.env.DATABASE_URL });
export const cookie = 'bharatbox_session';
export const publicOrigin = process.env.PUBLIC_ORIGIN ?? 'http://localhost:8080';
export const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, secure: publicOrigin.startsWith('https:'), path: '/' };

type Account = {
  id: string; email: string; quota_bytes: string; used_bytes: string; is_admin: boolean; totp_enabled: boolean;
};

export function sessionToken(req: Request) {
  const value = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? digest(value) : null;
}

export async function account(req: Request) {
  const key = sessionToken(req);
  if (!key) throw new UnauthorizedException();
  const result = await db.query<Account>(`SELECT users.id, email, quota_bytes, used_bytes, is_admin,
          EXISTS (SELECT 1 FROM account_totp WHERE user_id = users.id AND pending_until IS NULL) AS totp_enabled
          FROM users JOIN sessions ON users.id = sessions.user_id WHERE token_hash = $1 AND expires_at > now()`, [key]);
  if (!result.rowCount) throw new UnauthorizedException();
  await db.query("UPDATE sessions SET last_seen_at=now() WHERE token_hash=$1 AND (last_seen_at IS NULL OR last_seen_at<now()-interval '5 minutes')",[key]);
  return result.rows[0];
}
