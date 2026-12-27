import {
  BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpException, HttpStatus,
  NotFoundException, Param, Post, Req, Res, StreamableFile, UnauthorizedException,
} from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Readable } from 'node:stream';
import { liveItem } from './drive';
import { attachmentDisposition, safePreview } from './preview';
import { account, cookie, db, publicOrigin } from './request-auth';
import { digest, hashPassword, token, verifyPassword } from './security';
import { readObject } from './storage';

const grantCookie = 'bharatbox_share';
const grantsPath = '/api/public/shares/grants/';
const grantLifetime = 10 * 60_000;
const passwordWindow = 5 * 60_000;
const opaque = /^[A-Za-z0-9_-]{43}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const strictIso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const shareAttempts = new Map<string, number>();
let activePasswordWindow = -1;

const passwordField = { type: 'string', minLength: 12, maxLength: 128, writeOnly: true };

type ShareRecord = {
  download_limit: number | null;
  id: string;
  owner_id: string;
  item_id: string;
  password_hash: string | null;
  expires_at: Date | null;
};
type FileItem = NonNullable<Awaited<ReturnType<typeof liveItem>>> & { object_key: string };

export const publicShareRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: req => ipKeyGenerator(req.socket.remoteAddress ?? 'unknown'),
});

function refused(): never {
  throw new NotFoundException('File or share unavailable');
}

async function liveFile(owner: string, itemId: string): Promise<FileItem> {
  if (!uuid.test(itemId)) refused();
  const item = await liveItem(db, owner, itemId.toLowerCase());
  if (!item || item.kind !== 'file' || !item.object_key) refused();
  return { ...item, object_key: item.object_key };
}

function validPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128;
}

function expiresAt(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !strictIso.test(value)) throw new BadRequestException('Expiry must be a UTC timestamp');
  const time = new Date(value);
  if (!Number.isFinite(time.getTime()) || time <= new Date()) throw new BadRequestException('Expiry must be in the future');
  const canonical = value.length === 20 ? value.slice(0, -1) + '.000Z' : value;
  if (time.toISOString() !== canonical) throw new BadRequestException('Expiry must be a valid UTC timestamp');
  return time;
}

function allowPasswordAttempt(shareId: string) {
  const window = Math.floor(Date.now() / passwordWindow);
  if (window !== activePasswordWindow) {
    shareAttempts.clear();
    activePasswordWindow = window;
  }
  const attempts = shareAttempts.get(shareId) ?? 0;
  if (attempts >= 8) throw new HttpException('Too many attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
  shareAttempts.set(shareId, attempts + 1);
}

function grantSecret(req: Request) {
  return req.headers.cookie?.split(';').map(piece => piece.trim())
    .find(piece => piece.startsWith(grantCookie + '='))?.slice(grantCookie.length + 1);
}

async function grantedFile(req: Request, grantId: string, download = false) {
  const value = grantSecret(req);
  if (!uuid.test(grantId) || !value || !opaque.test(value)) refused();
  const result = await db.query<ShareRecord>(
    `SELECT s.id, s.owner_id, s.item_id, s.download_limit FROM share_grants g JOIN drive_shares s ON g.share_id = s.id
     WHERE g.id = $1 AND g.secret_hash = $2 AND g.expires_at > now()
       AND (s.expires_at IS NULL OR s.expires_at > now())`,
    [grantId, digest(value)],
  );
  const share = result.rows[0];
  if (!share) refused();
  const item = await liveFile(share.owner_id, share.item_id);
  if (share.download_limit !== null) {
    // A preview can expose the full file. Limited links only allow counted GETs.
    if (!download || req.method !== 'GET') refused();
    const claim = await db.query(
      `UPDATE drive_shares SET downloads = downloads + 1
       WHERE id = $1 AND downloads < download_limit
         AND (expires_at IS NULL OR expires_at > now()) RETURNING id`, [share.id]);
    if (!claim.rowCount) refused();
  }
  return item;
}

async function readFileObject(item: FileItem) {
  const object = await readObject(item.object_key);
  if (!object.Body) refused();
  return { stream: object.Body as Readable, length: object.ContentLength };
}

@Controller()
export class ShareController {
  @Post('drive/items/:id/shares')
  @ApiCookieAuth(cookie)
  @ApiOperation({ summary: 'Create a file share and return its token once' })
  @ApiBody({ schema: { type: 'object', properties: { password: passwordField, downloadLimit: { type: 'integer', minimum: 1, maximum: 10000 }, expiresAt: { type: 'string', format: 'date-time' } } } })
  async create(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    const owner = (await account(req)).id;
    await liveFile(owner, id);
    const expiry = expiresAt(body?.expiresAt);
    const limit = body?.downloadLimit;
    if (limit !== undefined && (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 10000)) {
      throw new BadRequestException('Download limit must be 1–10000');
    }
    const password = body?.password;
    if (password !== undefined && !validPassword(password)) throw new BadRequestException('Use a password of 12–128 characters');
    const raw = token();
    const result = await db.query(
      `INSERT INTO drive_shares (owner_id, item_id, token_hash, password_hash, expires_at, download_limit)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, expires_at AS "expiresAt", created_at AS "createdAt", password_hash IS NOT NULL AS "passwordProtected", download_limit AS "downloadLimit", downloads`,
      [owner, id, digest(raw), typeof password === 'string' ? await hashPassword(password) : null, expiry, limit ?? null],
    );
    return { ...result.rows[0], token: raw };
  }

  @Get('drive/shared')
  @ApiCookieAuth(cookie)
  async shared(@Req() req: Request) {
    const { id } = await account(req);
    const result = await db.query(
      `WITH RECURSIVE active AS (
         SELECT id, parent_id FROM drive_items WHERE owner_id=$1 AND parent_id IS NULL AND trashed_at IS NULL
         UNION ALL
         SELECT d.id, d.parent_id FROM drive_items d JOIN active a ON a.id=d.parent_id
         WHERE d.owner_id=$1 AND d.trashed_at IS NULL
       )
       SELECT d.id, d.name, d.kind, d.bytes, d.parent_id, d.modified_at, d.starred, d.revision
       FROM drive_items d JOIN active a ON d.id=a.id WHERE d.owner_id=$1 AND EXISTS (
         SELECT 1 FROM drive_shares s WHERE s.item_id=d.id AND s.owner_id=$1
         AND (s.expires_at IS NULL OR s.expires_at>now())
         AND (s.download_limit IS NULL OR s.downloads<s.download_limit)
       ) ORDER BY d.name`, [id]);
    return result.rows;
  }

  @Get('drive/items/:id/shares')
  @ApiCookieAuth(cookie)
  @ApiOperation({ summary: 'List shares for an owned file without disclosing tokens' })
  async list(@Req() req: Request, @Param('id') id: string) {
    const owner = (await account(req)).id;
    await liveFile(owner, id);
    const result = await db.query(
      `SELECT id, expires_at AS "expiresAt", created_at AS "createdAt", password_hash IS NOT NULL AS "passwordProtected", download_limit AS "downloadLimit", downloads
       FROM drive_shares WHERE owner_id = $1 AND item_id = $2 ORDER BY created_at DESC, id`,
      [owner, id],
    );
    return result.rows;
  }

  @Delete('drive/shares/:id')
  @ApiCookieAuth(cookie)
  @ApiOperation({ summary: 'Revoke a share and all outstanding grants' })
  @HttpCode(204)
  async revoke(@Req() req: Request, @Param('id') id: string) {
    const owner = (await account(req)).id;
    if (!uuid.test(id)) refused();
    const result = await db.query('DELETE FROM drive_shares WHERE owner_id = $1 AND id = $2', [owner, id]);
    if (!result.rowCount) refused();
  }

  @Post('public/shares/open')
  @ApiOperation({ summary: 'Exchange a share token for a short-lived download grant' })
  @ApiBody({ schema: { type: 'object', required: ['token'], properties: { token: { type: 'string', writeOnly: true }, password: passwordField } } })
  @HttpCode(200)
  async open(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    if (typeof body?.token !== 'string' || !opaque.test(body.token)) refused();
    const result = await db.query<ShareRecord>(
      `SELECT id, owner_id, item_id, password_hash, expires_at, download_limit FROM drive_shares
       WHERE token_hash = $1 AND (download_limit IS NULL OR downloads < download_limit) AND (expires_at IS NULL OR expires_at > now())`,
      [digest(body.token)],
    );
    const share = result.rows[0];
    if (!share) refused();
    const item = await liveFile(share.owner_id, share.item_id);
    if (share.password_hash) {
      if (body.password === undefined || body.password === '') {
        throw new UnauthorizedException({ code: 'SHARE_PASSWORD_REQUIRED', message: 'Share password required' });
      }
      allowPasswordAttempt(share.id);
      if (!validPassword(body.password) || !(await verifyPassword(body.password, share.password_hash))) {
        throw new UnauthorizedException({ code: 'INVALID_SHARE_PASSWORD', message: 'Invalid share password' });
      }
    }
    const value = token();
    await db.query('DELETE FROM share_grants WHERE share_id = $1 AND expires_at <= now()', [share.id]);
    const grant = await db.query<{ id: string; expires_at: Date }>(
      `INSERT INTO share_grants (share_id, secret_hash, expires_at)
       SELECT id, $2, LEAST(expires_at, now() + $3::bigint * interval '1 millisecond') FROM drive_shares
       WHERE id = $1 AND (expires_at IS NULL OR expires_at > now()) RETURNING id, expires_at`,
      [share.id, digest(value), grantLifetime],
    );
    if (!grant.rowCount) refused();
    const { id, expires_at } = grant.rows[0];
    res.cookie(grantCookie, value, {
      path: grantsPath + id, expires: expires_at,
      httpOnly: true, sameSite: 'strict', secure: publicOrigin.startsWith('https:'),
    });
    return { grantId: id, name: item.name, bytes: item.bytes, expiresAt: share.expires_at, limited: share.download_limit !== null };
  }

  @Get('public/shares/grants/:grantId/download')
  @ApiOperation({ summary: 'Download a file using an active share grant' })
  async download(@Req() req: Request, @Param('grantId') grantId: string) {
    const item = await grantedFile(req, grantId, true);
    const { stream, length } = await readFileObject(item);
    return new StreamableFile(stream, {
      type: 'application/octet-stream', length, disposition: attachmentDisposition(item.name),
    });
  }

  @Get('public/shares/grants/:grantId/preview')
  @ApiOperation({ summary: 'Preview a supported file using an active share grant' })
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  async publicPreview(@Req() req: Request, @Param('grantId') grantId: string) {
    const item = await grantedFile(req, grantId);
    return safePreview(item.name, item.bytes, async () => (await readFileObject(item)).stream);
  }

  @Get('drive/files/:id/preview')
  @ApiCookieAuth(cookie)
  @ApiOperation({ summary: 'Preview supported text and raster images in an owned file' })
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  async ownerPreview(@Req() req: Request, @Param('id') id: string) {
    const item = await liveFile((await account(req)).id, id);
    return safePreview(item.name, item.bytes, async () => (await readFileObject(item)).stream);
  }
}
