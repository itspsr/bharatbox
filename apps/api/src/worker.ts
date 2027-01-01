import 'reflect-metadata';
import { Queue, Worker } from 'bullmq';
import { createServer } from 'node:http';
import { claimReminderPush, recordDueReminders, settleReminderPush } from './reminders';
import { sendReminderPush } from './push';
import { db } from './request-auth';
import { expireUpload } from './storage';
import { processNextAiTagJob } from './ai';

const queueName = 'drive-cleanup';
const jobName = 'expire-uploads';
const reminderQueueName = 'reminders';
const reminderJobName = 'dispatch-due-reminders';
const aiQueueName = 'ai-tagging';
const aiJobName = 'tag-photos';
const aiInterval = Number(process.env.AI_TAGGING_INTERVAL_MS ?? 20000);
const batchSize = 25;
const pushBatchSize = 10;

async function main() {
  const redisUrl = process.env.REDIS_URL;
  const databaseUrl = process.env.DATABASE_URL;
  const interval = Number(process.env.UPLOAD_CLEANUP_INTERVAL_MS ?? 60000);
  const reminderInterval = Number(process.env.REMINDER_INTERVAL_MS ?? 15000);
  if (!redisUrl || !databaseUrl) throw new Error('REDIS_URL and DATABASE_URL are required');
  if (!Number.isSafeInteger(interval) || interval < 1000) throw new Error('Invalid upload cleanup interval');

  if (!Number.isSafeInteger(reminderInterval) || reminderInterval < 1000) throw new Error('Invalid reminder interval');
  await db.query('SELECT 1');

  const producerConnection = { url: redisUrl, maxRetriesPerRequest: 1 };
  const workerConnection = { url: redisUrl, maxRetriesPerRequest: null };
  const queue = new Queue(queueName, { connection: producerConnection });
  const reminderQueue = new Queue(reminderQueueName, { connection: producerConnection });
  const aiQueue = new Queue(aiQueueName, { connection: producerConnection });
  let stopping = false;
  const worker = new Worker(queueName, async job => {
    if (job.name !== jobName) throw new Error('Unrecognized cleanup job');
    const result = await db.query<{ id: string; owner_id: string }>(
      'SELECT id, owner_id FROM upload_sessions WHERE completed_item IS NULL AND expires_at <= now() ORDER BY expires_at, id LIMIT $1',
      [batchSize],
    );
    // Undoable workbook deletes expire without reviving or touching live rows.
    await db.query(`DELETE FROM workbooks WHERE (owner_id,id) IN (SELECT owner_id,id FROM workbooks WHERE deleted_at<now()-interval '24 hours' ORDER BY deleted_at LIMIT 100 FOR UPDATE SKIP LOCKED)`);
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
  }, { connection: workerConnection });
  const reminderWorker = new Worker(reminderQueueName, async job => {
    if (job.name !== reminderJobName) throw new Error('Unrecognized reminder job');
    await recordDueReminders(db, batchSize);
    for (let index = 0; index < pushBatchSize && !stopping; index++) {
      const attempt = await claimReminderPush(db);
      if (!attempt) break;
      try {
        await sendReminderPush(attempt.owner_id, attempt.id);
      } catch {
        console.error('Reminder push delivery will be retried if attempts remain');
        await settleReminderPush(db, attempt, false);
        continue;
      }
      await settleReminderPush(db, attempt, true);
    }
  }, { connection: workerConnection });

  // Self-hosted AI photo tagging: one photo at a time (old hardware),
  // only for accounts that enabled AI and did not pause tagging.
  const aiWorker = new Worker(aiQueueName, async job => {
    if (job.name !== aiJobName) throw new Error('Unrecognized AI job');
    for (let index = 0; index < 20 && !stopping; index++) {
      if (!(await processNextAiTagJob(db))) break;
    }
  }, { connection: workerConnection, concurrency: 1 });

  const queueError = (error: Error) => console.error('Background queue error', error.name);
  queue.on('error', queueError);
  worker.on('error', queueError);
  reminderQueue.on('error', queueError);
  reminderWorker.on('error', queueError);
  worker.on('failed', (_job, error) => console.error('Drive cleanup job failed', error.name));
  reminderWorker.on('failed', (_job, error) => console.error('Reminder job failed', error.name));
  aiQueue.on('error', queueError);
  aiWorker.on('error', queueError);
  aiWorker.on('failed', (_job, error) => console.error('AI tagging job failed', error.name));

  const workers = [worker, reminderWorker, aiWorker];
  await Promise.all(workers.map(active => active.waitUntilReady()));
  const clients = await Promise.all(workers.map(active => active.getBackend().client));
  const options = {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: { count: 20 },
    removeOnFail: { count: 100 },
  };
  await Promise.all([
    queue.upsertJobScheduler(jobName, { every: interval }, { name: jobName, opts: options }),
    reminderQueue.upsertJobScheduler(reminderJobName, { every: reminderInterval }, { name: reminderJobName, opts: options }),
    aiQueue.upsertJobScheduler(aiJobName, { every: Number.isSafeInteger(aiInterval) && aiInterval >= 1000 ? aiInterval : 20000 }, { name: aiJobName, opts: options }),
  ]);

  const health = createServer((request, response) => {
    if (request.url !== '/health' || request.method !== 'GET') {
      response.writeHead(404).end();
      return;
    }
    const ready = !stopping && workers.every(active => active.isRunning()) && clients.every(client => client.status === 'ready');
    response.writeHead(ready ? 200 : 503).end();
  });
  health.listen(8081, '127.0.0.1');

  async function stop() {
    if (stopping) return;
    stopping = true;
    health.close();
    await Promise.all([worker.close(), queue.close(), reminderWorker.close(), reminderQueue.close(), aiWorker.close(), aiQueue.close()]);
    await db.end();
  }

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void stop().catch(error => {
      console.error('Background worker shutdown failed', error.name);
      process.exit(1);
    }));
  }
}

main().catch(error => {
  console.error('Background worker startup failed', error.message);
  process.exit(1);
});
