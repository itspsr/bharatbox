import { randomBytes } from 'node:crypto';
import {
  BadRequestException, ConflictException, ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { digest, verifyPassword } from './security';
import {
  decryptTotpSecret, encryptTotpSecret, generateTotpSecret, matchingTotpStep, totpEncryptionReady,
} from './mfa';

type TotpRow = {
  encrypted_secret: string;
  pending_until: Date | null;
  last_used_step: string | null;
};

export async function accountTransaction<T>(
  db: Pool, id: string, operation: (tx: PoolClient) => Promise<T>,
) {
  const tx = await db.connect();
  try {
    await tx.query('BEGIN');
    await tx.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [id]);
    const result = await operation(tx);
    await tx.query('COMMIT');
    return result;
  } catch (error) {
    await tx.query('ROLLBACK');
    throw error;
  } finally {
    tx.release();
  }
}

async function activeSession(tx: PoolClient, id: string, key: string | null) {
  const session = await tx.query(
    'SELECT 1 FROM sessions WHERE token_hash = $1 AND user_id = $2 AND expires_at > now()', [key, id],
  );
  if (!session.rowCount) throw new UnauthorizedException();
}

async function checkPassword(tx: PoolClient, id: string, password: unknown) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new UnauthorizedException('Invalid credentials');
  }
  const user = await tx.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [id]);
  if (!(await verifyPassword(password, user.rows[0].password_hash))) throw new UnauthorizedException('Invalid credentials');
}

function requireEncryption() {
  if (!totpEncryptionReady()) throw new ServiceUnavailableException('Two-factor authentication is unavailable');
}

async function factor(tx: PoolClient, id: string) {
  const result = await tx.query<TotpRow>(
    'SELECT encrypted_secret, pending_until, last_used_step FROM account_totp WHERE user_id = $1', [id],
  );
  return result.rows[0];
}

async function revokeOtherSessions(tx: PoolClient, id: string, key: string | null) {
  await tx.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [id, key]);
}

export function startTotp(db: Pool, id: string, key: string | null, email: string, password: unknown) {
  requireEncryption();
  return accountTransaction(db, id, async tx => {
    await activeSession(tx, id, key);
    await checkPassword(tx, id, password);
    const current = await factor(tx, id);
    if (current && !current.pending_until) throw new ConflictException('Two-factor authentication is already enabled');

    const secret = generateTotpSecret();
    await tx.query(
      `INSERT INTO account_totp (user_id, encrypted_secret, pending_until)
       VALUES ($1, $2, now() + interval '10 minutes')
       ON CONFLICT (user_id) DO UPDATE SET encrypted_secret = excluded.encrypted_secret, pending_until = excluded.pending_until`,
      [id, encryptTotpSecret(secret)],
    );
    const query = new URLSearchParams({ secret, issuer: 'BharatBox', algorithm: 'SHA1', digits: '6', period: '30' });
    return { secret, uri: 'otpauth://totp/BharatBox:' + encodeURIComponent(email) + '?' + query.toString() };
  });
}

export function enableTotp(db: Pool, id: string, key: string | null, code: unknown) {
  requireEncryption();
  return accountTransaction(db, id, async tx => {
    await activeSession(tx, id, key);
    const current = await factor(tx, id);
    if (!current?.pending_until || current.pending_until.getTime() <= Date.now()) {
      throw new BadRequestException('Start a new two-factor setup');
    }
    const step = typeof code === 'string' ? matchingTotpStep(decryptTotpSecret(current.encrypted_secret), code) : null;
    if (step === null) throw new UnauthorizedException('Invalid authenticator code');

    const rawCodes = Array.from({ length: 10 }, () => randomBytes(10).toString('hex'));
    await tx.query('INSERT INTO totp_recovery_codes SELECT $1, unnest($2::text[])', [id, rawCodes.map(digest)]);
    await tx.query('UPDATE account_totp SET pending_until = NULL, last_used_step = $2 WHERE user_id = $1', [id, step]);
    await revokeOtherSessions(tx, id, key);
    return { recoveryCodes: rawCodes.map(value => value.match(/.{5}/g)!.join('-')) };
  });
}

async function consumeFactor(tx: PoolClient, id: string, current: TotpRow, code: unknown) {
  requireEncryption();
  if (typeof code !== 'string' || code.length > 32) throw new UnauthorizedException('Invalid verification code');
  if (/^\d{6}$/.test(code)) {
    const step = matchingTotpStep(decryptTotpSecret(current.encrypted_secret), code);
    if (step !== null && step > Number(current.last_used_step)) {
      await tx.query('UPDATE account_totp SET last_used_step = $2 WHERE user_id = $1', [id, step]);
      return;
    }
  } else {
    const normalized = code.trim().toLowerCase().replace(/-/g, '');
    if (/^[a-f0-9]{20}$/.test(normalized)) {
      const removed = await tx.query('DELETE FROM totp_recovery_codes WHERE user_id = $1 AND code_hash = $2', [id, digest(normalized)]);
      if (removed.rowCount) return;
    }
  }
  throw new UnauthorizedException('Invalid verification code');
}

export async function verifyLoginFactor(tx: PoolClient, id: string, code: unknown) {
  const current = await factor(tx, id);
  if (!current || current.pending_until) return;
  if (code === undefined || code === '') {
    throw new UnauthorizedException({ message: 'Second factor required', code: 'SECOND_FACTOR_REQUIRED' });
  }
  await consumeFactor(tx, id, current, code);
}

export function disableTotp(db: Pool, id: string, key: string | null, password: unknown, code: unknown) {
  return accountTransaction(db, id, async tx => {
    await activeSession(tx, id, key);
    await checkPassword(tx, id, password);
    const current = await factor(tx, id);
    if (!current || current.pending_until) throw new ConflictException('Two-factor authentication is not enabled');
    await consumeFactor(tx, id, current, code);
    await tx.query('DELETE FROM account_totp WHERE user_id = $1', [id]);
    await revokeOtherSessions(tx, id, key);
  });
}
