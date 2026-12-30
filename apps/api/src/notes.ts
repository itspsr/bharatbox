import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Request } from 'express';
import { isDeepStrictEqual } from 'node:util';
import { requiredId } from './drive';
import { account, cookie, db } from './request-auth';

type Block = { text: string; type: 'paragraph' | 'check'; checked?: boolean; bold?: boolean; italic?: boolean };
type Content = { title: string; blocks: Block[]; tags: string[]; pinned: boolean };
type Note = Content & { id: string; revision: number; updatedAt: Date };
type StoredNote = Note & { deleted_at: Date | null };

const noteFields = 'id, title, blocks, tags, pinned, revision, updated_at AS "updatedAt"';
const maxRevisionBeforeUpdate = 2147483646;
const forbiddenText = /[\u0000\uD800-\uDFFF]/u;
const tagControl = /[\u0000-\u001f\u007f]/;

function revision(value: unknown, allowCreate: boolean) {
  const minimum = allowCreate ? 0 : 1;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maxRevisionBeforeUpdate) {
    throw new BadRequestException('Invalid note revision');
  }
  return value;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number, description: string) {
  if (typeof value !== 'string' || value.length > maxLength || forbiddenText.test(value)) {
    throw new BadRequestException('Invalid ' + description);
  }
  return value.normalize('NFC');
}

function block(value: unknown): Block {
  if (!isObject(value) || (value.type !== 'paragraph' && value.type !== 'check')) {
    throw new BadRequestException('Invalid note block');
  }
  for (const key of ['checked', 'bold', 'italic'] as const) {
    if (value[key] !== undefined && typeof value[key] !== 'boolean') {
      throw new BadRequestException('Invalid note formatting');
    }
  }
  return {
    text: text(value.text, 10000, 'note block text'),
    type: value.type,
    ...(value.type === 'check' ? { checked: value.checked === true } : {}),
    ...(value.bold === true ? { bold: true } : {}),
    ...(value.italic === true ? { italic: true } : {}),
  };
}

function tags(values: unknown) {
  if (!Array.isArray(values) || values.length > 20) throw new BadRequestException('Invalid note tags');
  const unique = new Map<string, string>();
  for (const value of values) {
    const name = text(value, 40, 'note tag').trim();
    if (!name || tagControl.test(name)) throw new BadRequestException('Invalid note tag');
    const key = name.toLowerCase();
    if (!unique.has(key)) unique.set(key, name);
  }
  return [...unique.values()];
}

function noteContent(value: unknown): Content {
  if (!isObject(value) || !Array.isArray(value.blocks) || value.blocks.length > 200 ||
      typeof value.pinned !== 'boolean') {
    throw new BadRequestException('Invalid note content');
  }
  const content = { title: text(value.title, 200, 'note title').trim(), blocks: value.blocks.map(block), tags: tags(value.tags), pinned: value.pinned };
  if (Buffer.byteLength(JSON.stringify(content)) > 64000) throw new BadRequestException('Note exceeds the 64 KB size limit');
  return content;
}

function isSameContent(existing: Content, requested: Content) {
  return existing.title === requested.title && existing.pinned === requested.pinned &&
    isDeepStrictEqual(existing.blocks, requested.blocks) && isDeepStrictEqual(existing.tags, requested.tags);
}

function conflict(current: Note | null): never {
  throw new ConflictException({
    message: 'This note has changed. Refresh before applying your edits.',
    code: 'NOTE_CONFLICT',
    current,
  });
}

async function currentNote(owner: string, id: string) {
  const result = await db.query<StoredNote>(
    `SELECT ${noteFields}, deleted_at FROM notes WHERE owner_id = $1 AND id = $2`, [owner, id],
  );
  return result.rows[0];
}

function activeNote(stored: StoredNote | undefined) {
  if (!stored) return null;
  const { deleted_at, ...note } = stored;
  return deleted_at ? null : note;
}

const noteSchema = {
  type: 'object',
  required: ['revision', 'title', 'blocks', 'tags', 'pinned'],
  properties: {
    revision: { type: 'integer', minimum: 0 },
    title: { type: 'string', maxLength: 200 },
    blocks: {
      type: 'array', maxItems: 200,
      items: {
        type: 'object', required: ['type', 'text'],
        properties: {
          type: { type: 'string', enum: ['paragraph', 'check'] },
          text: { type: 'string', maxLength: 10000 },
          checked: { type: 'boolean' }, bold: { type: 'boolean' }, italic: { type: 'boolean' },
        },
      },
    },
    tags: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 40 } },
    pinned: { type: 'boolean' },
  },
};

@Controller('notes')
@ApiCookieAuth(cookie)
export class NotesController {
  @Get()
  @ApiOperation({ summary: 'List or search personal notes with pinned notes first' })
  async list(@Req() req: Request, @Query('q') query?: unknown) {
    const { id: owner } = await account(req);
    const term = query === undefined ? '' : text(query, 200, 'note search').trim();
    const result = await db.query<Note>(
      `SELECT ${noteFields} FROM notes
       WHERE owner_id = $1 AND deleted_at IS NULL AND (
         $2 = '' OR strpos(lower(title), lower($2)) > 0 OR strpos(lower(search_text), lower($2)) > 0 OR
         EXISTS (SELECT 1 FROM unnest(tags) AS tag WHERE strpos(lower(tag), lower($2)) > 0)
       ) ORDER BY pinned DESC, updated_at DESC, id`,
      [owner, term],
    );
    return result.rows;
  }

  @Get(':noteId')
  async get(@Req() req: Request, @Param('noteId') rawId: string) {
    const { id: owner } = await account(req);
    const note = activeNote(await currentNote(owner, requiredId(rawId)));
    if (!note) throw new NotFoundException('Note unavailable');
    return note;
  }

  @Put(':noteId')
  @ApiBody({ schema: noteSchema })
  @ApiResponse({ status: 409, description: 'NOTE_CONFLICT with the current note or null when it has been removed' })
  async save(@Req() req: Request, @Param('noteId') rawId: string, @Body() input: unknown) {
    const { id: owner } = await account(req);
    const id = requiredId(rawId);
    const expected = revision(isObject(input) ? input.revision : undefined, true);
    const content = noteContent(input);
    const values = [owner, id, content.title, JSON.stringify(content.blocks), content.tags, content.pinned,
      content.blocks.map(item => item.text).join('\n')];

    const result = expected === 0
      ? await db.query<Note>(
          `INSERT INTO notes (owner_id,id,title,blocks,tags,pinned,search_text,revision)
           VALUES ($1,$2,$3,$4,$5,$6,$7,1) ON CONFLICT DO NOTHING RETURNING ${noteFields}`, values,
        )
      : await db.query<Note>(
          `UPDATE notes SET title = $3, blocks = $4, tags = $5, pinned = $6, search_text = $7,
             revision = revision + 1, updated_at = now()
           WHERE owner_id = $1 AND id = $2 AND revision = $8 AND deleted_at IS NULL
           RETURNING ${noteFields}`, [...values, expected],
        );
    if (result.rowCount) return result.rows[0];

    const existing = await currentNote(owner, id);
    if (!existing) throw new NotFoundException('Note unavailable');
    const current = activeNote(existing);
    if (current && current.revision === expected + 1 && isSameContent(current, content)) return current;
    conflict(current);
  }

  @Post(':noteId/restore')
  async restore(@Req() req:Request,@Param('noteId') rawId:string,@Body() input:unknown){
    const {id:owner}=await account(req);
    const id=requiredId(rawId);
    const expected=revision(isObject(input)?input.revision:undefined,false);
    const content=noteContent(input);
    const result=await db.query<Note>(`UPDATE notes SET deleted_at=NULL,title=$3,blocks=$4,tags=$5,pinned=$6,search_text=$7,
      revision=revision+1,updated_at=now()
      WHERE owner_id=$1 AND id=$2 AND revision=$8 AND deleted_at>=now()-interval '24 hours'
      RETURNING ${noteFields}`,[owner,id,content.title,JSON.stringify(content.blocks),content.tags,content.pinned,content.blocks.map(item=>item.text).join('\n'),expected]);
    if(result.rowCount)return result.rows[0];
    const existing=await currentNote(owner,id);
    if(!existing)throw new NotFoundException('Note unavailable');
    conflict(activeNote(existing));
  }

  @Delete(':noteId')
  @HttpCode(204)
  @ApiResponse({ status: 409, description: 'NOTE_CONFLICT with the current note or null when it has been removed' })
  async remove(@Req() req: Request, @Param('noteId') rawId: string, @Query('revision') rawRevision?: string) {
    const { id: owner } = await account(req);
    const id = requiredId(rawId);
    const expected = revision(typeof rawRevision === 'string' && /^[1-9][0-9]{0,9}$/.test(rawRevision)
      ? Number(rawRevision) : undefined, false);
    const result = await db.query(
      `UPDATE notes SET deleted_at = now(), updated_at = now(), revision = revision + 1,
         title = '', blocks = '[]', tags = '{}', pinned = false, search_text = ''
       WHERE owner_id = $1 AND id = $2 AND revision = $3 AND deleted_at IS NULL`, [owner, id, expected],
    );
    if (result.rowCount) return;
    const existing = await currentNote(owner, id);
    if (!existing) throw new NotFoundException('Note unavailable');
    if (existing.deleted_at && existing.revision === expected + 1) return;
    conflict(activeNote(existing));
  }
}
