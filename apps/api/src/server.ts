import {validAccountEmail} from './input-shapes';
import { limits,retain,archiveLimits,exportedSequences,confirmExport } from './maintenance';
import {recordVaultRequest} from './vault-audit';
import 'reflect-metadata';
import {VideoController} from './video';
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, HttpException, Module, NotFoundException, Param, Patch, Post, Put, Query, StreamableFile, Req, Res, UnauthorizedException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, raw, type Request, type Response } from 'express';
import type { Readable } from 'node:stream';
import * as storage from './storage';
import type { Pool, PoolClient } from 'pg';
import * as auth from './auth';
import * as admin from './admin';
import {deviceLabel,healthReport} from './health-report';
import {hostState,setSchedule,enqueueHost,parseHostRequest} from './host-operations';
import {healthPolicy,saveHealthPolicy} from './health-policy';
import {createDavCredential,davCredentials,webdav,webdavRateLimit} from './webdav';
import * as drive from './drive';
import { parentId, requiredId } from './drive';
import { account, cookie, cookieOptions, db, publicOrigin, sessionToken } from './request-auth';
import { ShareController, publicShareRateLimit } from './shares';
import { NotesController } from './notes';
import { PhotosController } from './photos';
import { SheetsController } from './sheets';
import { RemindersController } from './reminders';
import { PushController } from './push';
import { AiController } from './ai';
import { attachmentDisposition } from './preview';
import { readFile } from 'node:fs/promises';
import {
  digest, enforceAccountLoginLimit, fileName, hashPassword, loginRateLimit, mfaRateLimit, passwordNeedsRehash, signupRateLimit, token, verifyPassword,
} from './security';

const day = 86400000;
const passwordField = { type: 'string', minLength: 12, maxLength: 128, writeOnly: true };
const emailField = { type: 'string', format: 'email', maxLength: 254 };
const codeField = { type: 'string', maxLength: 32, writeOnly: true };
const credentialsSchema = {
  type: 'object',
  properties: { email: emailField, password: passwordField },
  required: ['email', 'password'],
};

function credentials(body: Record<string, unknown> | undefined) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!validAccountEmail(email) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new BadRequestException('Enter a valid email and a password of 12–128 characters.');
  }
  return { email, password };
}

async function createSession(database: Pool | PoolClient, id: string, agent?:string) {
  const value = token();
  await database.query('INSERT INTO sessions (token_hash,user_id,expires_at,device_label,last_seen_at) VALUES ($1,$2,$3,$4,now())', [digest(value), id, new Date(Date.now() + 7 * day),deviceLabel(agent)]);
  return value;
}

function writeSessionCookie(res: Response, value: string) {
  res.cookie(cookie, value, { ...cookieOptions, maxAge: 7 * day });
}

async function discardRejectedChunk(req: Request) {
  // A reverse proxy may still be sending the part when authorization fails.
  // Drain one bounded part without materializing it so the caller gets the HTTP status.
  let consumed = 0;
  try {
    for await (const chunk of req) {
      consumed += chunk.length;
      if (consumed > storage.partBytes) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function attachment(file: { name: string; body: unknown; length: number | undefined }) {
  return new StreamableFile(file.body as Readable, {
    type: 'application/octet-stream', length: file.length,
    disposition: attachmentDisposition(file.name),
  });
}

@Controller()
class BharatBoxController {
  @Get('health')
  async health() {
    await db.query('SELECT 1');
    return { ok: true, service: 'bharatbox', origin: publicOrigin };
  }

  @Post('auth/signup')
  @ApiBody({ schema: credentialsSchema })
  async signup(@Req() req:Request,@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    const { email, password } = credentials(body);
    const result = await db.query('INSERT INTO users (email, password_hash, quota_bytes) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id', [email, await hashPassword(password), admin.signupQuota(process.env.DEFAULT_QUOTA_GIB)]);
    if (!result.rowCount) throw new ConflictException('Account already exists');
    writeSessionCookie(res, await createSession(db, result.rows[0].id,req.get('User-Agent')));
    return { email };
  }

  @Get('auth/activity')
  @ApiCookieAuth(cookie)
  @ApiOperation({ summary: 'Show the last 100 account changes without content or credentials' })
  async activity(@Req() req: Request) {
    const { id } = await account(req);
    return (await db.query(
      'SELECT sequence, category, operation, recorded_at AS "recordedAt" FROM account_activity WHERE owner_id=$1 ORDER BY sequence DESC LIMIT 100',
      [id],
    )).rows;
  }

  @Post('auth/login')
  @ApiBody({ schema: { ...credentialsSchema, properties: { ...credentialsSchema.properties, code: codeField } } })
  @ApiResponse({ status: 401, description: 'Invalid credentials or verification code. A missing factor returns SECOND_FACTOR_REQUIRED.' })
  @HttpCode(200)
  async login(@Req() req:Request,@Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    const { email, password } = credentials(body);
    enforceAccountLoginLimit(email);
    const result = await db.query('SELECT id, password_hash FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    const valid = await verifyPassword(password, user?.password_hash ?? dummyHash);
    if (!user || !valid) throw new UnauthorizedException('Invalid credentials');
    const upgradedHash = passwordNeedsRehash(user.password_hash) ? await hashPassword(password) : null;
    const value = await auth.accountTransaction(db, user.id, async tx => {
      await auth.verifyLoginFactor(tx, user.id, body?.code);
      if (upgradedHash) {
        await tx.query('UPDATE users SET password_hash = $1 WHERE id = $2 AND password_hash = $3', [upgradedHash, user.id, user.password_hash]);
      }
      return createSession(tx, user.id,req.get('User-Agent'));
    });
    writeSessionCookie(res, value);
    return { email };
  }

  @Delete('auth/session')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await db.query('DELETE FROM sessions WHERE token_hash = $1', [sessionToken(req)]);
    res.clearCookie(cookie, cookieOptions);
  }

  @Post('auth/totp/setup')
  @ApiCookieAuth(cookie)
  @ApiBody({ schema: { type: 'object', properties: { password: passwordField }, required: ['password'] } })
  @ApiOperation({ summary: 'Start authenticator enrollment and return the secret and provisioning URI' })
  @HttpCode(200)
  async setupTotp(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id, email } = await account(req);
    return auth.startTotp(db, id, sessionToken(req), email, body?.password);
  }

  @Post('auth/totp/enable')
  @ApiCookieAuth(cookie)
  @ApiBody({ schema: { type: 'object', properties: { code: codeField }, required: ['code'] } })
  @ApiOperation({ summary: 'Enable TOTP and return the one-time set of recovery codes' })
  @HttpCode(200)
  async enableTotp(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    return auth.enableTotp(db, id, sessionToken(req), body?.code);
  }

  @Post('auth/totp/disable')
  @ApiCookieAuth(cookie)
  @ApiBody({ schema: { type: 'object', properties: { password: passwordField, code: codeField }, required: ['password', 'code'] } })
  @HttpCode(204)
  async disableTotp(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    await auth.disableTotp(db, id, sessionToken(req), body?.password, body?.code);
  }

  @Get('auth/sessions')
  @ApiCookieAuth(cookie)
  async sessions(@Req() req: Request) {
    const { id } = await account(req);
    const result = await db.query(
      `SELECT id, created_at AS "createdAt", expires_at AS "expiresAt", device_label AS device, last_seen_at AS "lastSeenAt", token_hash = $2 AS current
       FROM sessions WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC, id`,
      [id, sessionToken(req)],
    );
    return result.rows;
  }

  @Delete('auth/sessions')
  @HttpCode(204)
  async revokeOthers(@Req() req:Request){
    const {id}=await account(req);
    await db.query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2',[id,sessionToken(req)]);
  }

  @Delete('auth/sessions/:sessionId')
  @ApiCookieAuth(cookie)
  @HttpCode(204)
  async revokeSession(@Req() req: Request, @Param('sessionId') sessionId: string, @Res({ passthrough: true }) res: Response) {
    const { id } = await account(req);
    const key = sessionToken(req);
    const result = await db.query(
      'DELETE FROM sessions WHERE user_id = $1 AND id = $2 RETURNING token_hash = $3 AS current',
      [id, requiredId(sessionId), key],
    );
    if (!result.rowCount) throw new NotFoundException('Session unavailable');
    if (result.rows[0].current) res.clearCookie(cookie, cookieOptions);
  }

  @Get('account')
  async me(@Req() req: Request) {
    return account(req);
  }

  @Get('auth/webdav')
  async webdavKeys(@Req() req:Request){return davCredentials((await account(req)).id);}
  @Post('auth/webdav')
  async webdavCreate(@Req() req:Request,@Body() body:{label?:string;strictCase?:boolean}){return createDavCredential((await account(req)).id,body?.label,body?.strictCase);}
  @Delete('auth/webdav/:id')
  @HttpCode(204)
  async webdavRevoke(@Req() req:Request,@Param('id') id:string){
    await db.query('DELETE FROM webdav_credentials WHERE owner_id=$1 AND id=$2',[(await account(req)).id,requiredId(id)]);
  }

  @Get('admin/health')
  async adminHealth(@Req() req:Request){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return healthReport(db);
  }

  @Get('admin/health-policy')
  async getHealthPolicy(@Req() req:Request){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return healthPolicy(db);
  }

  @Put('admin/health-policy')
  async putHealthPolicy(@Req() req:Request,@Body() body:unknown){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return saveHealthPolicy(db,body);
  }

  @Get('admin/host-operations')
  async hostOperations(@Req() req:Request){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return hostState(db);
  }

  @Put('admin/backup-schedule')
  async backupSchedule(@Req() req:Request,@Body() body:unknown){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return setSchedule(db,body);
  }

  @Post('admin/host-operations')
  async startHostOperation(@Req() req:Request,@Body() body:unknown){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return enqueueHost(db,parseHostRequest(body));
  }

  @Get('admin/retention')
  async retention(@Req() req:Request){
    if(!(await account(req)).is_admin) throw new ForbiddenException();
    return (await db.query('SELECT days,keep_count AS count,CASE WHEN prune_days IS NOT NULL AND prune_count IS NOT NULL THEN jsonb_build_object(\'days\',prune_days,\'count\',prune_count) ELSE NULL END AS prune FROM activity_policy WHERE singleton')).rows[0]??{disabled:true};
  }

  @Put('admin/retention')
  async changeRetention(@Req() req:Request,@Body() body:unknown){
    if(!(await account(req)).is_admin) throw new ForbiddenException();
    if((body as {disabled?:unknown})?.disabled===true){
      await db.query('DELETE FROM activity_policy WHERE singleton');
      return {disabled:true};
    }
    const {days,count}=limits(body);
    const prune=archiveLimits(body);
    await db.query('INSERT INTO activity_policy(singleton,days,keep_count,prune_days,prune_count) VALUES(true,$1,$2,$3,$4) ON CONFLICT(singleton) DO UPDATE SET days=$1,keep_count=$2,prune_days=$3,prune_count=$4',[days,count,prune?.days??null,prune?.count??null]);
    return {days,count,prune};
  }

  @Get('admin/archive')
  async archive(@Req() req:Request,@Query('after') after='0'){
    if(!(await account(req)).is_admin) throw new ForbiddenException();
    if(typeof after!=='string'||!/^\d{1,19}$/.test(after)||BigInt(after)>9223372036854775807n) throw new BadRequestException();
    return (await db.query('SELECT entry FROM activity_archive WHERE sequence>$1 ORDER BY sequence LIMIT 1000',[after])).rows.map(r=>r.entry);
  }

  @Post('admin/archive/confirm')
  async confirmArchive(@Req() req:Request,@Body() body:unknown){
    if(!(await account(req)).is_admin) throw new ForbiddenException();
    const result=await confirmExport(db,exportedSequences(body));
    return {confirmed:result.rowCount};
  }

  @Get('admin/activity')
  async adminActivity(@Req() req:Request){
    if(!(await account(req)).is_admin)throw new ForbiddenException();
    return (await db.query('SELECT sequence::text,owner_id AS "accountId",category,operation,recorded_at AS "recordedAt" FROM account_activity ORDER BY sequence DESC LIMIT 1000')).rows;
  }

  @Get('admin/users')
  @ApiCookieAuth(cookie)
  async listAccounts(@Req() req: Request, @Query('after') cursor?: string) {
    const user = await account(req);
    if (!user.is_admin) throw new ForbiddenException();
    return admin.listAccounts(db, cursor === undefined ? null : requiredId(cursor));
  }

  @Patch('admin/users/:id/quota')
  @ApiCookieAuth(cookie)
  @ApiBody({ schema: {
    type: 'object', properties: { quotaBytes: { oneOf: [{ type: 'string', pattern: '^[0-9]+$' }, { type: 'integer', minimum: 0 }] } },
    required: ['quotaBytes'],
  } })
  async updateQuota(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    const user = await account(req);
    if (!user.is_admin) throw new ForbiddenException();
    return admin.updateQuota(db, requiredId(id), body?.quotaBytes);
  }

  @Get('workspace/search')
  async workspaceSearch(@Req() req: Request, @Query('q') value?: string) {
    const {id} = await account(req);
    const term = typeof value === 'string' ? value.normalize('NFC').trim() : '';
    if (!term || term.length > 200) throw new BadRequestException('Enter a search term up to 200 characters.');
    const [files,notes,sheets] = await Promise.all([
      drive.search(db,id,term,null),
      db.query('SELECT id,title FROM notes WHERE owner_id=$1 AND deleted_at IS NULL AND strpos(lower(title),lower($2))>0 ORDER BY updated_at DESC LIMIT 10',[id,term]),
      db.query('SELECT id,title FROM workbooks WHERE owner_id=$1 AND deleted_at IS NULL AND strpos(lower(title),lower($2))>0 ORDER BY updated_at DESC LIMIT 10',[id,term]),
    ]);
    return [...files.items.slice(0,10).map(item=>({kind:'file',item})),
      ...notes.rows.map(row=>({kind:'note',...row})),...sheets.rows.map(row=>({kind:'sheet',...row}))];
  }

  @Get('drive/items')
  async items(@Req() req: Request, @Query('parent') value?: string) {
    const { id } = await account(req);
    return drive.listItems(db, id, parentId(value));
  }

  @Patch('drive/items/:itemId')
  async changeItem(@Req() req: Request, @Param('itemId') itemId: string, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    return drive.changeItem(db, id, requiredId(itemId), body);
  }

  @Post('drive/items/:itemId/copy')
  async copyItem(@Req() req:Request,@Param('itemId') itemId:string,@Body() body:Record<string,unknown>){
    const {id}=await account(req);
    const name=fileName(body?.name);
    if(!name)throw new BadRequestException('Invalid copy name');
    return storage.copyDriveFile(db,id,requiredId(itemId),name,body?.revision);
  }

  @Post('drive/items/:itemId/trash')
  @HttpCode(204)
  async trash(@Req() req: Request, @Param('itemId') itemId: string,@Body() body?:Record<string,unknown>) {
    const { id } = await account(req);
    await drive.trashItem(db, id, requiredId(itemId),body?.revision);
  }

  @Get('drive/trash')
  async trashList(@Req() req: Request) {
    const { id } = await account(req);
    return drive.listTrash(db, id);
  }

  @Post('drive/items/:itemId/restore')
  @HttpCode(200)
  async restore(@Req() req: Request, @Param('itemId') itemId: string, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    return drive.restoreItem(db, id, requiredId(itemId), body?.parent,body?.revision);
  }

  @Get('drive/search')
  async search(@Req() req: Request, @Query('q') query?: string, @Query('after') cursor?: string) {
    const { id } = await account(req);
    return drive.search(db, id, query, cursor === undefined ? null : requiredId(cursor));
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
    const fileId = body?.fileId === undefined ? null : requiredId(body.fileId);
    return storage.startUpload(db, id, parentId(body?.parent), name, body?.bytes, fileId);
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
    return storage.finishUpload(db, id, requiredId(uploadId), req.get('X-BharatBox-Backup') === '1');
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
    return attachment(await storage.download(db, id, requiredId(fileId)));
  }

  @Get('drive/files/:fileId/video')
  async video(@Req() req: Request, @Param('fileId') fileId: string, @Res({ passthrough: true }) res: Response) {
    const { id } = await account(req);
    const file = await drive.liveItem(db, id, requiredId(fileId));
    const types = new Map([['mp4','video/mp4'], ['m4v','video/mp4'], ['mov','video/quicktime'],
      ['webm','video/webm'], ['3gp','video/3gpp'], ['mkv','video/x-matroska'], ['avi','video/x-msvideo'],
      ['mp3','audio/mpeg'],['ogg','audio/ogg'],['m4a','audio/mp4'],['wav','audio/wav'],['flac','audio/flac'],['aac','audio/aac']]);
    const type = types.get(file?.name.split('.').pop()?.toLowerCase() ?? '');
    if (!type || file?.kind !== 'file' || !file.object_key) throw new NotFoundException('Video unavailable');
    const size = Number(file.bytes);
    res.set({'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
    let range: string | undefined;
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
      const end = match?.[1] && match[2] ? Math.min(Number(match[2]),size-1) : size-1;
      if (!match || !Number.isSafeInteger(start) || start > end || start >= size) {
        res.set('Content-Range','bytes */'+size);
        res.status(416);
        return;
      }
      range = 'bytes='+start+'-'+end;
      res.status(206).set('Content-Range','bytes '+start+'-'+end+'/'+size);
    }
    const result = await storage.readObject(file.object_key,range);
    return new StreamableFile(result.Body as Readable, { type, length:result.ContentLength });
  }

  @Get('drive/files/:fileId/versions')
  async versions(@Req() req: Request, @Param('fileId') fileId: string) {
    const { id } = await account(req);
    return drive.listVersions(db, id, requiredId(fileId));
  }

  @Get('drive/files/:fileId/versions/:versionId')
  async downloadVersion(@Req() req: Request, @Param('fileId') fileId: string, @Param('versionId') versionId: string) {
    const { id } = await account(req);
    const { item, version } = await drive.findVersion(db, id, requiredId(fileId), requiredId(versionId));
    await recordVaultRequest(db,id,item.name);
    const object = await storage.readObject(version.object_key);
    return attachment({ name: item.name, body: object.Body, length: object.ContentLength });
  }

  @Post('drive/files/:fileId/versions/:versionId/restore')
  @HttpCode(200)
  async restoreVersion(@Req() req: Request, @Param('fileId') fileId: string, @Param('versionId') versionId: string) {
    const { id } = await account(req);
    return drive.restoreVersion(db, id, requiredId(fileId), requiredId(versionId));
  }

  @Post('drive/folders')
  async createFolder(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const { id } = await account(req);
    const name = fileName(body?.name);
    if (!name) throw new BadRequestException('Invalid folder name');
    return drive.createFolder(db, id, parentId(body?.parent), name);
  }
}

let dummyHash: string;
@Module({ controllers: [VideoController, BharatBoxController, ShareController, NotesController, PhotosController, SheetsController, RemindersController, PushController, AiController] })
class BharatBoxModule {}

async function bootstrap() {
  admin.signupQuota(process.env.DEFAULT_QUOTA_GIB);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  dummyHash = await hashPassword(token());
  const schemas = await Promise.all(['schema', 'shares', 'notes', 'reminders', 'push', 'sheets', 'photos', 'video', 'activity', 'host-operations', 'health-policy', 'ai'].map(name =>
    readFile('apps/api/src/' + name + '.sql', 'utf8'),
  ));
  await db.query(schemas.join('\n'));
  await storage.prepareStorage();
  const app = await NestFactory.create(BharatBoxModule);
  app.setGlobalPrefix('api');
  app.use('/api/webdav',webdavRateLimit,(req:Request,res:Response)=>void webdav(req,res));
  app.use('/api/auth/login', loginRateLimit);
  app.use('/api/auth/signup', signupRateLimit);
  app.use('/api/auth/totp', mfaRateLimit);
  app.use((req: Request, res: Response, next: (error?: unknown) => void) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const shareOrigin=process.env.PUBLIC_SHARE_ORIGIN;
    const publicSharePath=/^\/api\/public\/(?:shares|albums)(?:\/|$)/.test(req.path);
    const approvedShare=!!shareOrigin&&shareOrigin.startsWith('https://')&&req.headers.origin===shareOrigin&&publicSharePath;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== publicOrigin && !approvedShare) {
      res.status(403).json({ message: 'Invalid request origin' });
      return;
    }
    next();
  });
  app.use('/api/public/shares', publicShareRateLimit);
  app.use('/api/public/albums', publicShareRateLimit);
  // A named jsonParser layer would disable Nest's default parser on unrelated routes.
  const workbookParser = json({ limit: '2mb', inflate: false });
  app.use('/api/sheets', (req: Request, res: Response, next: (error?: unknown) => void) => workbookParser(req, res, next));
  const chunkParser = raw({ type: 'application/octet-stream', limit: storage.partBytes, inflate: false });
  app.use('/api/drive/uploads', async (req: Request, res: Response, next: (error?: unknown) => void) => {
    const match = req.method === 'PUT' && /^\/([a-f0-9-]{36})\/parts\/([1-9][0-9]{0,4})\/?$/i.exec(req.path);
    if (!match) return next();
    try {
      const { id } = await account(req);
      await storage.authorizeChunk(db, id, requiredId(match[1]));
      return chunkParser(req, res, next);
    } catch (error) {
      if (!(error instanceof HttpException)) return next(error);
      if (!(await discardRejectedChunk(req))) return;
      const body = error.getResponse();
      res.status(error.getStatus()).json(typeof body === 'string' ? { message: body } : body);
    }
  });
  const config = new DocumentBuilder().setTitle('BharatBox').setVersion('0.0.1').addCookieAuth(cookie, { type: 'apiKey' }, cookie).build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  app.enableShutdownHooks();
  await app.listen(4000, '0.0.0.0');
  setInterval(()=>void retain(db).catch(()=>console.error('Activity retention failed. Check administrator settings.')),3600000).unref();
}

bootstrap().catch(error => {
  console.error(error);
  process.exit(1);
});
