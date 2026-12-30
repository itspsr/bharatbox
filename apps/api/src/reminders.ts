import {
  BadRequestException, ConflictException, Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, Req,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { Pool } from 'pg';
import { requiredId } from './drive';
import { account, cookie, db } from './request-auth';

const repeats = ['none', 'daily', 'weekly'] as const;
type Repeat = typeof repeats[number];

const properties = {
  title: { type: 'string', minLength: 1, maxLength: 160 },
  dueAt: { type: 'string', format: 'date-time', description: 'UTC timestamp' },
  repeat: { type: 'string', enum: [...repeats] },
};

const reminderProjection = `id, title, due_at AS "dueAt", repeat_frequency AS "repeat",
  completed_at AS "completedAt", revision, created_at AS "createdAt", updated_at AS "updatedAt"`;

function titleValue(value: unknown) {
  if (typeof value === 'string') {
    const title = value.trim();
    if (title && title.length <= 160 && !/[\u0000-\u001f\u007f]/u.test(title)) return title;
  }
  throw new BadRequestException('Enter a reminder title of 1 to 160 characters');
}

function dueValue(value: unknown) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    const parsed = new Date(value);
    const canonical = value.length === 20 ? value.slice(0, -1) + '.000Z' : value;
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString() === canonical && parsed.getUTCFullYear() >= 1) return parsed;
  }
  throw new BadRequestException('Enter a valid UTC due date');
}

function repeatValue(value: unknown): Repeat {
  if (value === 'none' || value === 'daily' || value === 'weekly') return value;
  throw new BadRequestException('Repeat must be none, daily or weekly');
}

function revisionValue(value:unknown){
  if(value===undefined)return null;
  const rev=typeof value==='string'&&/^\d{1,10}$/.test(value)?Number(value):value;
  if(typeof rev!=='number'||!Number.isInteger(rev)||rev<1||rev>=2147483647)throw new BadRequestException('Invalid reminder revision');
  return rev;
}
async function missingOrChanged(owner:string,id:string,revision:number|null){
  if(revision!==null&&(await db.query('SELECT 1 FROM reminders WHERE owner_id=$1 AND id=$2',[owner,id])).rowCount)
    throw new ConflictException('Reminder changed elsewhere. Refresh before trying again.');
  throw new NotFoundException('Reminder unavailable');
}

@ApiTags('Reminders')
@ApiCookieAuth(cookie)
@Controller('reminders')
export class RemindersController {
  @Get()
  async list(@Req() request: Request) {
    const { id } = await account(request);
    const result = await db.query(
      `SELECT ${reminderProjection} FROM reminders WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY completed_at NULLS FIRST, due_at, id`,
      [id],
    );
    return result.rows;
  }

  @Post()
  @ApiBody({ schema: { type: 'object', properties, required: ['title', 'dueAt'] } })
  async create(@Req() request: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(request);
    const title = titleValue(body?.title);
    const due = dueValue(body?.dueAt);
    const repeat = body?.repeat === undefined ? 'none' : repeatValue(body.repeat);
    const result = await db.query(
      `INSERT INTO reminders (owner_id, title, due_at, repeat_frequency)
       VALUES ($1, $2, $3, $4) RETURNING ${reminderProjection}`,
      [id, title, due, repeat],
    );
    return result.rows[0];
  }

  @Get('occurrences')
  async occurrences(@Req() request: Request) {
    const { id } = await account(request);
    const result = await db.query(
      `SELECT id, reminder_id AS "reminderId", title, due_at AS "dueAt",
              created_at AS "createdAt", read_at AS "readAt"
       FROM reminder_occurrences o WHERE owner_id = $1 AND EXISTS(SELECT 1 FROM reminders r WHERE r.id=o.reminder_id AND r.owner_id=o.owner_id AND r.deleted_at IS NULL) ORDER BY due_at DESC, id LIMIT 100`,
      [id],
    );
    return result.rows;
  }

  @Patch('occurrences/:id/read')
  @HttpCode(204)
  async markRead(@Req() request: Request, @Param('id') occurrenceId: string) {
    const { id } = await account(request);
    const result = await db.query(
      'UPDATE reminder_occurrences o SET read_at = COALESCE(read_at, now()) WHERE owner_id = $1 AND id = $2 AND EXISTS(SELECT 1 FROM reminders r WHERE r.id=o.reminder_id AND r.owner_id=o.owner_id AND r.deleted_at IS NULL)',
      [id, requiredId(occurrenceId)],
    );
    if (!result.rowCount) throw new NotFoundException('Reminder notification unavailable');
  }

  @Patch(':id')
  @ApiBody({ schema: { type: 'object', properties: { ...properties, completed: { type: 'boolean' } } } })
  async update(@Req() request: Request, @Param('id') reminderId: string, @Body() body: Record<string, unknown>) {
    const { id } = await account(request);
    const title = body?.title === undefined ? null : titleValue(body.title);
    const due = body?.dueAt === undefined ? null : dueValue(body.dueAt);
    const repeat = body?.repeat === undefined ? null : repeatValue(body.repeat);
    const completed = body?.completed;
    const revision=revisionValue(body?.revision);
    if (completed !== undefined && typeof completed !== 'boolean') {
      throw new BadRequestException('Completed must be a boolean');
    }
    if (title === null && due === null && repeat === null && completed === undefined) {
      throw new BadRequestException('Specify a reminder change');
    }
    const result = await db.query(
      `UPDATE reminders SET
         title = COALESCE($3, title),
         due_at = COALESCE($4, due_at),
         repeat_frequency = COALESCE($5, repeat_frequency),
         completed_at = CASE WHEN $6::boolean IS NULL THEN completed_at WHEN $6 THEN COALESCE(completed_at, now()) END,
         dispatched_at = CASE
           WHEN COALESCE($4, due_at) <> due_at OR COALESCE($5, repeat_frequency) <> repeat_frequency THEN NULL
           ELSE dispatched_at
         END,
         updated_at = now(), revision=revision+1
       WHERE owner_id = $1 AND id = $2 AND deleted_at IS NULL AND ($7::int IS NULL OR revision=$7) RETURNING ${reminderProjection}`,
      [id, requiredId(reminderId), title, due, repeat, completed ?? null,revision],
    );
    if (!result.rowCount) return missingOrChanged(id,requiredId(reminderId),revision);
    return result.rows[0];
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() request: Request, @Param('id') reminderId: string,@Query('revision') expected?:string) {
    const { id } = await account(request);
    const revision=revisionValue(expected);
    const result=await db.query(`UPDATE reminders SET deleted_at=now(),updated_at=now(),revision=revision+1
      WHERE owner_id=$1 AND id=$2 AND deleted_at IS NULL AND ($3::int IS NULL OR revision=$3)`,[id,requiredId(reminderId),revision]);
    if(!result.rowCount)await missingOrChanged(id,requiredId(reminderId),revision);
  }

  @Post(':id/restore')
  async restore(@Req() request:Request,@Param('id') reminderId:string,@Body() body:Record<string,unknown>){
    const {id}=await account(request);
    const revision=revisionValue(body?.revision);
    if(revision===null)throw new BadRequestException('Choose the deleted reminder revision');
    const result=await db.query(`UPDATE reminders SET deleted_at=NULL,updated_at=now(),revision=revision+1
      WHERE owner_id=$1 AND id=$2 AND deleted_at>=now()-interval '24 hours' AND revision=$3 RETURNING ${reminderProjection}`,[id,requiredId(reminderId),revision]);
    if(!result.rowCount)return missingOrChanged(id,requiredId(reminderId),revision);
    return result.rows[0];
  }
}

export function recordDueReminders(database: Pool, limit: number) {
  // PostgreSQL locks and advances each reminder in the same statement that records its occurrence.
  // After downtime, record the earliest missed slot and advance to the first future slot.
  return database.query(
    `WITH expired AS (
       DELETE FROM reminders WHERE id IN(SELECT id FROM reminders WHERE deleted_at<now()-interval '24 hours' ORDER BY deleted_at LIMIT 100 FOR UPDATE SKIP LOCKED)
     ), due AS (
       SELECT id, owner_id, title, due_at, repeat_frequency FROM reminders
       WHERE deleted_at IS NULL AND completed_at IS NULL AND dispatched_at IS NULL AND due_at <= now()
       ORDER BY due_at, id LIMIT $1 FOR UPDATE SKIP LOCKED
     ), recorded AS (
       INSERT INTO reminder_occurrences (owner_id, reminder_id, title, due_at)
       SELECT owner_id, id, title, due_at FROM due
       ON CONFLICT (reminder_id, due_at) DO NOTHING
     )
     UPDATE reminders AS reminder
     SET dispatched_at = CASE WHEN due.repeat_frequency = 'none' THEN now() END,
         due_at = CASE due.repeat_frequency
           WHEN 'daily' THEN date_bin(interval '24 hours', now(), due.due_at) + interval '24 hours'
           WHEN 'weekly' THEN date_bin(interval '168 hours', now(), due.due_at) + interval '168 hours'
           ELSE due.due_at
         END, updated_at = now(), revision=reminder.revision+1
     FROM due WHERE reminder.id = due.id`,
    [limit],
  );
}

type PushAttempt = { id: string; owner_id: string; push_attempts: number };

export async function claimReminderPush(database: Pool) {
  // Claim only one row at a time so processing a slow request never exhausts the next row's lease.
  const result = await database.query<PushAttempt>(
    `WITH next AS (
       SELECT id FROM reminder_occurrences o
       WHERE EXISTS(SELECT 1 FROM reminders r WHERE r.id=o.reminder_id AND r.owner_id=o.owner_id AND r.deleted_at IS NULL) AND push_finished_at IS NULL AND push_attempts < 3 AND push_available_at <= now()
       ORDER BY push_available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     UPDATE reminder_occurrences AS occurrence
     SET push_attempts = push_attempts + 1, push_available_at = now() + interval '2 minutes'
     FROM next WHERE occurrence.id = next.id
     RETURNING occurrence.id, occurrence.owner_id, occurrence.push_attempts`,
  );
  return result.rows[0] ?? null;
}

export function settleReminderPush(database: Pool, attempt: PushAttempt, succeeded: boolean) {
  // Compare attempts so a worker that lost its lease cannot finalize another worker's delivery.
  return database.query(
    `UPDATE reminder_occurrences
     SET push_finished_at = CASE WHEN $3::boolean OR push_attempts = 3 THEN now() END,
         push_available_at = now() + interval '1 minute' * push_attempts
     WHERE id = $1 AND push_attempts = $2`,
    [attempt.id, attempt.push_attempts, succeeded],
  );
}
