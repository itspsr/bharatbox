import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { requiredId } from './drive';
import { account, cookie, db } from './request-auth';

const summary = 'id, title, revision, updated_at AS "updatedAt"';
const invalidText = /[\u0000\uD800-\uDFFF]/u;
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Keep snapshots safe to parse as PostgreSQL JSONB and merge in the editor.
function safeTree(value: unknown, depth = 0): boolean {
  if (depth > 64) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return !invalidText.test(value);
  if (Array.isArray(value)) return value.every(item => safeTree(item, depth + 1));
  return !record(value) || Object.entries(value).every(([key, child]) =>
    !unsafeKeys.has(key) && !invalidText.test(key) && safeTree(child, depth + 1));
}

function validWorkbook(snapshot: unknown) {
  if (!record(snapshot) || !record(snapshot.sheets) || !Array.isArray(snapshot.sheetOrder)) return false;
  const { sheetOrder, sheets } = snapshot;
  return sheetOrder.length > 0 && sheetOrder.length === Object.keys(sheets).length &&
    new Set(sheetOrder).size === sheetOrder.length &&
    sheetOrder.every(key => typeof key === 'string' && key && Object.hasOwn(sheets, key) && record(sheets[key])) &&
    safeTree(snapshot);
}

function conflict(): never {
  throw new ConflictException({ code: 'SHEET_CONFLICT', message: 'This workbook changed. Reload before saving.' });
}

async function rejectStaleWrite(owner: string, id: string) {
  const exists = await db.query('SELECT 1 FROM workbooks WHERE owner_id = $1 AND id = $2', [owner, id]);
  if (!exists.rowCount) throw new NotFoundException('Workbook unavailable');
  conflict();
}

@Controller('sheets')
@ApiCookieAuth(cookie)
export class SheetsController {
  @Get()
  @ApiOperation({ summary: 'List personal workbooks, newest first, without their snapshots' })
  async list(@Req() req: Request) {
    const { id } = await account(req);
    return (await db.query(`SELECT ${summary} FROM workbooks WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY updated_at DESC, id`, [id])).rows;
  }

  @Get(':id')
  async open(@Req() req: Request, @Param('id') id: string) {
    const owner = await account(req);
    const result = await db.query(`SELECT ${summary}, snapshot FROM workbooks WHERE owner_id = $1 AND id = $2 AND deleted_at IS NULL`, [owner.id, requiredId(id)]);
    if (!result.rowCount) throw new NotFoundException('Workbook unavailable');
    return result.rows[0];
  }

  @Put(':id')
  @ApiOperation({ summary: 'Save a Univer workbook up to 2 MiB. Use revision zero for creation.' })
  @ApiBody({ schema: {
    type: 'object', required: ['title', 'revision', 'snapshot'], properties: {
      title: { type: 'string', minLength: 1, maxLength: 200 },
      revision: { type: 'integer', minimum: 0 },
      snapshot: { type: 'object', required: ['sheets', 'sheetOrder'], additionalProperties: true },
    },
  } })
  @ApiResponse({ status: 409, description: 'SHEET_CONFLICT when another save has won' })
  async save(@Req() req: Request, @Param('id') rawId: string, @Body() body: unknown) {
    const { id: owner } = await account(req);
    const id = requiredId(rawId);
    if (!record(body) || typeof body.revision !== 'number' || !Number.isInteger(body.revision) ||
        body.revision < 0 || body.revision >= 2147483647 || typeof body.title !== 'string' ||
        !body.title.trim() || body.title.length > 200 || invalidText.test(body.title) || !validWorkbook(body.snapshot)) {
      throw new BadRequestException('Invalid workbook title, revision or snapshot');
    }
    const args = [owner, id, body.title.trim(), JSON.stringify(body.snapshot)];
    const result = body.revision === 0
      ? await db.query(`INSERT INTO workbooks (owner_id, id, title, snapshot) VALUES ($1,$2,$3,$4)
          ON CONFLICT DO NOTHING RETURNING ${summary}, snapshot`, args)
      : await db.query(`UPDATE workbooks SET title = $3, snapshot = $4, updated_at = now(), revision = revision + 1
          WHERE owner_id = $1 AND id = $2 AND revision = $5 AND deleted_at IS NULL RETURNING ${summary}, snapshot`, [...args, body.revision]);
    if (!result.rowCount) return rejectStaleWrite(owner, id);
    return result.rows[0];
  }

  @Patch(':id/title')
  async rename(@Req() req:Request,@Param('id') rawId:string,@Body() body:unknown){
    const {id:owner}=await account(req);const id=requiredId(rawId);
    if(!record(body)||typeof body.title!=='string'||!body.title.trim()||body.title.length>200||invalidText.test(body.title)||
      typeof body.revision!=='number'||!Number.isInteger(body.revision)||body.revision<1||body.revision>=2147483647)
      throw new BadRequestException('Invalid workbook title or revision');
    const result=await db.query(`UPDATE workbooks SET title=$3,revision=revision+1,updated_at=now()
      WHERE owner_id=$1 AND id=$2 AND revision=$4 AND deleted_at IS NULL RETURNING ${summary}`,[owner,id,body.title.trim(),body.revision]);
    if(!result.rowCount)return rejectStaleWrite(owner,id);
    return result.rows[0];
  }

  @Post(':id/restore')
  async restore(@Req() req:Request,@Param('id') rawId:string,@Body() body:unknown){
    const {id:owner}=await account(req);const id=requiredId(rawId);
    if(!record(body)||typeof body.revision!=='number'||!Number.isInteger(body.revision)||body.revision<1||body.revision>=2147483647)
      throw new BadRequestException('Invalid workbook revision');
    const result=await db.query(`UPDATE workbooks SET deleted_at=NULL,revision=revision+1,updated_at=now()
      WHERE owner_id=$1 AND id=$2 AND revision=$3 AND deleted_at>=now()-interval '24 hours' RETURNING ${summary},snapshot`,[owner,id,body.revision]);
    if(!result.rowCount)return rejectStaleWrite(owner,id);
    return result.rows[0];
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiResponse({ status: 409, description: 'SHEET_CONFLICT when the revision is stale' })
  async remove(@Req() req: Request, @Param('id') rawId: string, @Query('revision') revision: string) {
    const { id: owner } = await account(req);
    const id = requiredId(rawId);
    if (typeof revision !== 'string' || !/^[1-9]\d{0,9}$/.test(revision) || Number(revision) >= 2147483647) {
      throw new BadRequestException('Expected a positive workbook revision');
    }
    const result = await db.query('UPDATE workbooks SET deleted_at=now(),revision=revision+1,updated_at=now() WHERE owner_id = $1 AND id = $2 AND revision = $3 AND deleted_at IS NULL', [owner, id, revision]);
    if (!result.rowCount) await rejectStaleWrite(owner, id);
  }
}
