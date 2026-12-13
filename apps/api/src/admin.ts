import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Pool } from 'pg';
import { accountTransaction } from './auth';

const pageSize = 50;

export async function listAccounts(db: Pool, after: string | null) {
  const result = await db.query(
    'SELECT id, email, quota_bytes, used_bytes FROM users WHERE ($1::uuid IS NULL OR id > $1) ORDER BY id LIMIT $2',
    [after, pageSize + 1],
  );
  const users = result.rows.slice(0, pageSize);
  return { users, nextCursor: result.rows.length > pageSize ? users[pageSize - 1].id as string : null };
}

export function updateQuota(db: Pool, id: string, value: unknown) {
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof text !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(text) || BigInt(text) > 9223372036854775807n) {
    throw new BadRequestException('Quota must be a nonnegative byte count within the database limit');
  }
  return accountTransaction(db, id, async tx => {
    const account = await tx.query(
      `SELECT used_bytes::numeric + COALESCE(
        (SELECT SUM(bytes) FROM upload_sessions WHERE owner_id = users.id AND completed_item IS NULL), 0
      ) AS committed_and_reserved FROM users WHERE id = $1`,
      [id],
    );
    if (!account.rowCount) throw new NotFoundException('Account unavailable');
    if (BigInt(text) < BigInt(account.rows[0].committed_and_reserved)) {
      throw new ConflictException('Quota cannot be below used and reserved storage');
    }
    const updated = await tx.query(
      'UPDATE users SET quota_bytes = $2 WHERE id = $1 RETURNING id, email, quota_bytes, used_bytes',
      [id, text],
    );
    return updated.rows[0];
  });
}

export function signupQuota(gib = '1') {
  if (!/^[1-9][0-9]{0,9}$/.test(gib) || BigInt(gib) > 8589934591n) {
    throw new Error('DEFAULT_QUOTA_GIB must be a positive whole number up to 8589934591');
  }
  return (BigInt(gib) * 1073741824n).toString();
}
