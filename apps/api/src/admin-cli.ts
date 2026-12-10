import { Pool } from 'pg';

async function main() {
  const [action, rawEmail, ...remaining] = process.argv.slice(2);
  if (!['grant', 'revoke'].includes(action) || !rawEmail || remaining.length) {
    throw new Error('Usage: node dist/admin-cli.js grant|revoke ACCOUNT_EMAIL');
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  const db = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const result = await db.query('UPDATE users SET is_admin = $1 WHERE email = $2', [action === 'grant', rawEmail.trim().toLowerCase()]);
    if (!result.rowCount) throw new Error('Account does not exist');
    console.log(action === 'grant' ? 'Administrator access granted' : 'Administrator access revoked');
  } finally {
    await db.end();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Administrator update failed');
  process.exitCode = 1;
});
