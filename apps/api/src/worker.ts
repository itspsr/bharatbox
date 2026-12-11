import { Queue, Worker } from 'bullmq';
import { createServer } from 'node:http';
import { Pool } from 'pg';
import { expireUpload } from './storage';

const queueName = 'drive-cleanup';
const jobName = 'expire-uploads';
const batchSize = 25;

async function main() {
  const redisUrl = process.env.REDIS_URL;
  const databaseUrl = process.env.DATABASE_URL;
  const interval = Number(process.env.UPLOAD_CLEANUP_INTERVAL_MS ?? 60000);
  if (!redisUrl || !databaseUrl) throw new Error('REDIS_URL and DATABASE_URL are required');
  if (!Number.isSafeInteger(interval) || interval < 1000) throw new Error('Invalid upload cleanup interval');

  const db = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  await db.query('SELECT 1');

  const queue = new Queue(queueName, { connection: { url: redisUrl, maxRetriesPerRequest: 1 } });
  let stopping = false;
  const worker = new Worker(queueName, async job => {
    if (job.name !== jobName) throw new Error('Unrecognized cleanup job');
    const result = await db.query<{ id: string; owner_id: string }>(
      'SELECT id, owner_id FROM upload_sessions WHERE completed_item IS NULL AND expires_at <= now() ORDER BY expires_at, id LIMIT $1',
      [batchSize],
    );
    let failed = 0;
    for (const row of result.rows) {
      if (stopping) return;
      try {
        await expireUpload(db, row.owner_id, row.id);
      } catch {
        failed++;
      }
    }
    if (failed) throw new Error(failed + ' upload cleanup operations failed');
  }, { connection: { url: redisUrl, maxRetriesPerRequest: null } });

  const queueError = (error: Error) => console.error('Drive cleanup queue error', error.name);
  queue.on('error', queueError);
  worker.on('error', queueError);
  worker.on('failed', (_job, error) => console.error('Drive cleanup job failed', error.message));

  await worker.waitUntilReady();
  const client = await worker.getBackend().client;
  await queue.upsertJobScheduler(jobName, { every: interval }, {
    name: jobName,
    opts: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { count: 20 },
      removeOnFail: { count: 100 },
    },
  });

  const health = createServer((request, response) => {
    if (request.url !== '/health' || request.method !== 'GET') {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(!stopping && client.status === 'ready' && worker.isRunning() ? 200 : 503).end();
  });
  health.listen(8081, '127.0.0.1');

  async function stop() {
    if (stopping) return;
    stopping = true;
    health.close();
    await Promise.all([worker.close(), queue.close()]);
    await db.end();
  }

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void stop().catch(error => {
      console.error('Drive cleanup shutdown failed', error.name);
      process.exit(1);
    }));
  }
}

main().catch(error => {
  console.error('Drive cleanup startup failed', error.message);
  process.exit(1);
});
