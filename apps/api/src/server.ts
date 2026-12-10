import 'reflect-metadata';
import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Module, Param, Post, Put, Query, StreamableFile, Req, Res, UnauthorizedException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { raw, type Request, type Response } from 'express';
import type { Readable } from 'node:stream';
import * as storage from './storage';
import { rateLimit } from 'express-rate-limit';
import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
import { digest, fileName, hashPassword, token, verifyPassword } from './security';

const db = new Pool({ connectionString: process.env.DATABASE_URL });
const cookie = 'bharatbox_session';
const publicOrigin = process.env.PUBLIC_ORIGIN ?? 'http://localhost:8080';
const cookieOptions = { httpOnly: true, sameSite: 'strict' as const, secure: publicOrigin.startsWith('https:'), path: '/' };
const day = 86400000;

function credentials(body: Record<string, unknown> | undefined) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new BadRequestException('Enter a valid email and a password of 12–128 characters.');
  }
  return { email, password };
}

function sessionToken(req: Request) {
  const value = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? digest(value) : null;
}

async function account(req: Request) {
  const key = sessionToken(req);
  if (!key) throw new UnauthorizedException();
  const result = await db.query('SELECT users.id, email, quota_bytes, used_bytes FROM users JOIN sessions ON users.id = sessions.user_id WHERE token_hash = $1 AND expires_at > now()', [key]);
  if (!result.rowCount) throw new UnauthorizedException();
  return result.rows[0];
}

async function session(res: Response, id: string) {
  const value = token();
  await db.query('INSERT INTO sessions VALUES ($1, $2, $3)', [digest(value), id, new Date(Date.now() + 7 * day)]);
  res.cookie(cookie, value, { ...cookieOptions, maxAge: 7 * day });
}

function parentId(value: unknown) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) throw new BadRequestException('Invalid folder ID');
  return value;
}

async function folder(owner: string, parent: string | null) {
  if (!parent) return;
  const result = await db.query("SELECT id FROM drive_items WHERE owner_id = $1 AND id = $2 AND kind = 'folder'", [owner, parent]);
  if (!result.rowCount) throw new BadRequestException('Folder unavailable');
}

function requiredId(value: string) {
  const id = parentId(value);
  if (!id) throw new BadRequestException('Invalid ID');
  return id;
}

@Controller()
class BharatBoxController {
  @Get('health')
  async health() {
    await db.query('SELECT 1');
    return { ok: true };
  }

  @Post('auth/signup')
  async signup(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    const { email, password } = credentials(body);
    const result = await db.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id', [email, await hashPassword(password)]);
    if (!result.rowCount) throw new ConflictException('Account already exists');
    await session(res, result.rows[0].id);
    return { email };
  }

  @Post('auth/login')
  @HttpCode(200)
  async login(@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    const { email, password } = credentials(body);
    const result = await db.query('SELECT id, password_hash FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    const valid = await verifyPassword(password, user?.password_hash ?? dummyHash);
    if (!user || !valid) throw new UnauthorizedException('Invalid credentials');
    await session(res, user.id);
    return { email };
  }

  @Delete('auth/session')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await db.query('DELETE FROM sessions WHERE token_hash = $1', [sessionToken(req)]);
    res.clearCookie(cookie, cookieOptions);
  }

  @Get('account')
  async me(@Req() req: Request) {
    return account(req);
  }

  @Get('drive/items')
  async items(@Req() req: Request, @Query('parent') value?: string) {
    const { id } = await account(req);
    const parent = parentId(value);
    await folder(id, parent);
    const result = await db.query('SELECT id, name, kind, bytes FROM drive_items WHERE owner_id = $1 AND parent_id IS NOT DISTINCT FROM $2::uuid ORDER BY lower(name), id LIMIT 200', [id, parent]);
    return result.rows;
  }

  @Get('drive/uploads')
  async uploads(@Req() req: Request, @Query('id') uploadId?: string) {
    const { id } = await account(req);
    return storage.uploadStatus(db, id, uploadId === undefined ? undefined : requiredId(uploadId));
  }

  @Post('drive/uploads')
  async startUpload(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const name = fileName(body?.name);
    if (!name) throw new BadRequestException('Invalid file name');
    const parent = parentId(body?.parent);
    await folder(id, parent);
    return storage.startUpload(db, id, parent, name, body?.bytes);
  }

  @Put('drive/uploads/:uploadId/parts/:number')
  @HttpCode(204)
  async putPart(@Req() req: Request, @Param('uploadId') uploadId: string, @Param('number') number: string, @Body() body: unknown) {
    const { id } = await account(req);
    await storage.putPart(db, id, requiredId(uploadId), Number(number), body);
  }

  @Post('drive/uploads/:uploadId/complete')
  @HttpCode(200)
  async complete(@Req() req: Request, @Param('uploadId') uploadId: string) {
    const { id } = await account(req);
    return storage.finishUpload(db, id, requiredId(uploadId));
  }

  @Delete('drive/uploads/:uploadId')
  @HttpCode(204)
  async cancel(@Req() req: Request, @Param('uploadId') uploadId: string) {
    const { id } = await account(req);
    await storage.cancelUpload(db, id, requiredId(uploadId));
  }

  @Get('drive/files/:fileId')
  async download(@Req() req: Request, @Param('fileId') fileId: string) {
    const { id } = await account(req);
    const file = await storage.download(db, id, requiredId(fileId));
    const encoded = encodeURIComponent(file.name).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16));
    return new StreamableFile(file.body as Readable, {
      type: 'application/octet-stream', length: file.length,
      disposition: "attachment; filename*=UTF-8''" + encoded,
    });
  }

  @Post('drive/folders')
  async createFolder(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const name = fileName(body?.name);
    if (!name) throw new BadRequestException('Invalid folder name');
    const parent = parentId(body?.parent);
    await folder(id, parent);
    const result = await db.query('INSERT INTO drive_items (owner_id, parent_id, name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id, name, kind, bytes', [id, parent, name]);
    if (!result.rowCount) throw new ConflictException('That name is already in use');
    return result.rows[0];
  }
}

let dummyHash: string;
@Module({ controllers: [BharatBoxController] })
class BharatBoxModule {}

async function bootstrap() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  dummyHash = await hashPassword(token());
  await db.query(await readFile('apps/api/src/schema.sql', 'utf8'));
  await storage.prepareStorage();
  const app = await NestFactory.create(BharatBoxModule);
  app.setGlobalPrefix('api');
  app.use('/api/auth', rateLimit({ windowMs: 60000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.use((req: Request, res: Response, next: (error?: unknown) => void) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== publicOrigin) {
      res.status(403).json({ message: 'Invalid request origin' });
      return;
    }
    next();
  });
  app.use('/api/drive/uploads', raw({ type: 'application/octet-stream', limit: storage.partBytes, inflate: false }));
  const config = new DocumentBuilder().setTitle('BharatBox').setVersion('0.0.1').addCookieAuth(cookie).build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  app.enableShutdownHooks();
  await app.listen(4000, '0.0.0.0');
}

bootstrap().catch(error => {
  console.error(error);
  process.exit(1);
});
