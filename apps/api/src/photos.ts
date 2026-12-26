import { accountTransaction } from './auth';
import {
  BadRequestException, ConflictException, Body, Controller, Delete, Get, Header, HttpCode, NotFoundException,
  Param, Post, Put, Query, Req, StreamableFile, UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import sharp from 'sharp';
import { photoTags } from './photo-tags';
import { classifyCollection } from './photo-collections';
import { db, account } from './request-auth';
import { digest, token } from './security';
import { requiredId, liveItem } from './drive';
import { readObject } from './storage';
import { backfillMedia, mediaStatus } from './media-jobs';

const visibleFiles = `WITH RECURSIVE visible AS (
  SELECT id, kind, name, object_key, bytes, ARRAY[]::text[] AS folders FROM drive_items
  WHERE owner_id = $1 AND parent_id IS NULL AND trashed_at IS NULL
  UNION ALL
  SELECT c.id, c.kind, c.name, c.object_key, c.bytes, p.folders || p.name FROM drive_items c
    JOIN visible p ON c.parent_id = p.id
    WHERE c.owner_id = $1 AND c.trashed_at IS NULL
)
SELECT v.id, v.name, v.bytes, v.folders, f.id AS version, extract(epoch from f.created_at)::text AS epoch, m.captured_at AS "capturedAt", m.camera, m.latitude, m.longitude,
       m.width, m.height, m.digest, d.color, d.blurhash, f.created_at AS "uploadedAt",
       EXISTS(SELECT 1 FROM photo_archive WHERE owner_id=$1 AND item_id=v.id) AS archived,
       ARRAY(SELECT tag FROM photo_labels WHERE owner_id=$1 AND item_id=v.id ORDER BY tag) AS labels,
       ARRAY(SELECT album_id FROM album_photos WHERE owner_id=$1 AND item_id=v.id) AS albums
FROM visible v
JOIN drive_file_versions f ON f.item_id=v.id AND f.object_key=v.object_key
LEFT JOIN photo_metadata m ON m.owner_id=$1 AND m.object_key=v.object_key
LEFT JOIN photo_derivatives d ON d.owner_id=$1 AND d.object_key=v.object_key
WHERE v.kind='file'`;
const visiblePhotos = visibleFiles + ` AND lower(v.name) ~ '[.](jpg|jpeg|png|webp|gif)$' AND v.bytes BETWEEN 1 AND 33554432
ORDER BY COALESCE(m.captured_at, f.created_at) DESC, v.id`;

const maxPixels = 50000000;
function unavailable(): never { throw new NotFoundException('Photo unavailable'); }

async function photo(owner: string, id: string) {
  const item = await liveItem(db, owner, requiredId(id));
  if (!item?.object_key || Number(item.bytes) > 33554432 || !/\.(jpe?g|png|webp|gif)$/i.test(item.name)) unavailable();
  const object = await readObject(item.object_key);
  if (!object.Body || object.ContentLength !== Number(item.bytes)) unavailable();
  const data = Buffer.from(await object.Body.transformToByteArray());
  const magic = data.subarray(0, 12).toString('hex');
  if (!/^(?:ffd8ff|89504e470d0a1a0a|47494638(?:37|39)61|52494646.{8}57454250)/.test(magic)) {
    throw new UnsupportedMediaTypeException('Unsupported image');
  }
  const image = sharp(data, { limitInputPixels: maxPixels });
  const meta = await image.metadata().catch(() => null);
  if (!meta || !['jpeg','png','gif','webp'].includes(meta.format)) throw new UnsupportedMediaTypeException('Unsupported image');
  return { image, data, meta, key: item.object_key };
}

async function thumbnail(owner: string, id: string, size?:string, version?:string) {
  // Keep legacy JPEG endpoint unchanged; modern gallery explicitly requests WebP.
  if(size==='320'||size==='960'){
    const item=await liveItem(db,owner,requiredId(id));
    if(!item?.object_key)unavailable();
    if(version!==undefined && !(await db.query('SELECT 1 FROM drive_file_versions WHERE owner_id=$1 AND item_id=$2 AND object_key=$3 AND id=$4',[owner,id,item.object_key,requiredId(version)])).rowCount) unavailable();
    const column=size==='320'?'small':'large';
    const cached=await db.query<{data:Buffer}>(`SELECT ${column} AS data FROM photo_derivatives WHERE owner_id=$1 AND object_key=$2`,[owner,item.object_key]);
    const data=cached.rows[0]?.data;
    if(data)return new StreamableFile(data,{type:'image/webp',length:data.length});
    const {image}=await photo(owner,id);
    const webp=await image.rotate().resize(Number(size),Number(size),{fit:'inside',withoutEnlargement:true}).webp({quality:74}).toBuffer();
    return new StreamableFile(webp,{type:'image/webp',length:webp.length});
  }
  const { image,key } = await photo(owner, id);
  if(version!==undefined && !(await db.query(
    'SELECT 1 FROM drive_file_versions WHERE owner_id=$1 AND item_id=$2 AND object_key=$3 AND id=$4',
    [owner,id,key,requiredId(version)])).rowCount) unavailable();
  const jpeg = await image.rotate().resize(960, 960, { fit: 'inside', withoutEnlargement: true }).jpeg({quality: 82, progressive: true}).toBuffer()
    .catch(() => { throw new UnsupportedMediaTypeException('Cannot render image'); });
  return new StreamableFile(jpeg, { type: 'image/jpeg', length: jpeg.length });
}

async function sharedAlbum(raw: unknown) {
  if (typeof raw !== 'string' || !/^[\w-]{43}$/.test(raw)) unavailable();
  const { rows } = await db.query('SELECT id, owner_id, name FROM albums WHERE share_hash=$1 AND (link_until IS NULL OR link_until>now())', [digest(raw)]);
  if (!rows.length) unavailable();
  return rows[0];
}

@Controller()
export class PhotosController {
  @Get('collections')
  async collections(@Req() req: Request, @Query('limit') limit?:string, @Query('after') after?:string) {
    const {id}=await account(req);
    const paged=limit!==undefined;
    if(paged && (typeof limit!=='string'||!/^[1-9][0-9]{0,2}$/.test(limit)||Number(limit)>500))
      throw new BadRequestException('Choose 1–500 items');
    const params:string[]=[id];
    if(after!==undefined){
      if(!paged || typeof after!=='string'||!/^\d{1,11}(?:\.\d{1,6})?_[a-f0-9-]{36}$/.test(after))
        throw new BadRequestException('Invalid cursor');
      const [epoch,item]=after.split('_');
      params.push(epoch,requiredId(item));
    }
    const sql=visibleFiles + ` AND (
      (lower(v.name) ~ '[.](jpg|jpeg|png|webp|gif)$' AND v.bytes BETWEEN 1 AND 33554432)
      OR lower(v.name) ~ '[.](mp4|m4v|webm|mov|avi|mkv|3gp|pdf|docx?|xlsx?|pptx?|txt|csv|odt|rtf)$')
      ${after?'AND (extract(epoch from f.created_at)<$2::numeric OR (extract(epoch from f.created_at)=$2::numeric AND v.id>$3::uuid))':''}
      ORDER BY f.created_at DESC,v.id`;
    if(!paged) return (await db.query(sql,params)).rows.map(classifyCollection);
    params.push(String(Number(limit)+1));
    const result=await db.query(sql+
      ' LIMIT $'+params.length,params);
    const more=result.rows.length>Number(limit);
    if(more) result.rows.pop();
    const last=result.rows.at(-1);
    return {items:result.rows.map(classifyCollection),next:more?last.epoch+'_'+last.id:null};

  }

  @Put('collections/:id/:tag')
  @HttpCode(204)
  async label(@Req() req:Request,@Param('id') id:string,@Param('tag') tag:string,@Body() body:{enabled?:boolean}){
    const owner=(await account(req)).id;
    if(!['favourites','selfies','portraits','documents','archived'].includes(tag)||typeof body?.enabled!=='boolean')
      throw new BadRequestException('Invalid collection');
    const file=await liveItem(db,owner,requiredId(id));
    if(file?.kind!=='file') unavailable();
    if(tag==='archived'){
      if(body.enabled) await db.query('INSERT INTO photo_archive(owner_id,item_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[owner,id]);
      else await db.query('DELETE FROM photo_archive WHERE owner_id=$1 AND item_id=$2',[owner,id]);
      return;
    }
    if(body.enabled) await db.query('INSERT INTO photo_labels(owner_id,item_id,tag) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[owner,id,tag]);
    else await db.query('DELETE FROM photo_labels WHERE owner_id=$1 AND item_id=$2 AND tag=$3',[owner,id,tag]);
  }

  @Get('photos')
  async list(@Req() req: Request) {
    const {id} = await account(req);
    return (await db.query(visiblePhotos, [id])).rows;
  }

  @Post('photos/:id/index')
  @HttpCode(200)
  async index(@Req() req: Request, @Param('id') rawId: string) {
    const owner = (await account(req)).id;
    const {data, key, meta} = await photo(owner, rawId);
    const { captured, camera, latitude, longitude } = photoTags(meta.exif);
    await db.query(`INSERT INTO photo_metadata(owner_id,object_key,digest,captured_at,latitude,longitude,camera,width,height)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (object_key) DO NOTHING`,
      [owner,key,createHash('sha256').update(data).digest('hex'),captured,latitude,longitude,camera,meta.width,meta.height]);
    return { indexed: true };
  }

  @Get('photos/jobs')
  async jobs(@Req() req:Request){return mediaStatus(db,(await account(req)).id);}
  @Post('photos/jobs/backfill')
  async backfill(@Req() req:Request){return backfillMedia(db,(await account(req)).id);}
  @Put('photos/jobs/pause')
  @HttpCode(204)
  async pause(@Req() req:Request,@Body() body:{paused?:boolean}){
    if(typeof body?.paused!=='boolean')throw new BadRequestException('Choose pause or resume.');
    await db.query('INSERT INTO media_preferences(owner_id,backfill_paused) VALUES($1,$2) ON CONFLICT(owner_id) DO UPDATE SET backfill_paused=EXCLUDED.backfill_paused',[(await account(req)).id,body.paused]);
  }
  @Post('photos/takeout')
  @HttpCode(200)
  async takeout(@Req() req: Request, @Body() body: {
    fingerprint?: string; digest?: string; album?: string; capturedAt?: string;
  }) {
    const owner = (await account(req)).id;
    const { fingerprint, digest: expected, album, capturedAt } = body ?? {};
    if (typeof fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(fingerprint) ||
        typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected) ||
        (album != null && (typeof album !== 'string' || !album.trim() || album.length > 512 || album.includes('\0')))) {
      throw new BadRequestException('Invalid import details');
    }
    if (capturedAt != null && typeof capturedAt !== 'string') throw new BadRequestException('Invalid capture date');
    const date = capturedAt == null ? null : new Date(capturedAt);
    if (date && (!Number.isFinite(date.getTime()) ||
        date.toISOString() !== capturedAt || date.getUTCFullYear() < 1)) {
      throw new BadRequestException('Invalid capture date');
    }
    // Search only files visible to this account. No client-supplied owner or album IDs.
    const matches = await db.query(`SELECT v.id FROM drive_file_versions f JOIN drive_items v
      ON v.owner_id=f.owner_id AND v.id=f.item_id AND v.object_key=f.object_key
      WHERE f.owner_id=$1 AND f.part_fingerprint=$2 AND v.trashed_at IS NULL
      AND lower(v.name) ~ '[.](jpg|jpeg|png|webp|gif)$' ORDER BY f.created_at,v.id`, [owner,fingerprint]);
    let id: string | undefined;
    for (const candidate of matches.rows) {
      if (await liveItem(db,owner,candidate.id)) { id=candidate.id; break; }
    }
    if (!id) return { needsUpload:true };
    const {data,key,meta} = await photo(owner,id);
    if (createHash('sha256').update(data).digest('hex') !== expected) {
      throw new ConflictException('Stored bytes do not match the staged photo');
    }
    const { captured, camera, latitude, longitude } = photoTags(meta.exif);
    return accountTransaction(db,owner,async tx => {
      if ((await liveItem(tx,owner,id))?.object_key !== key) unavailable();
      const saved = await tx.query(`INSERT INTO photo_metadata(owner_id,object_key,digest,captured_at,latitude,longitude,camera,width,height)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (object_key) DO UPDATE
        SET captured_at=COALESCE(photo_metadata.captured_at,EXCLUDED.captured_at)
        WHERE photo_metadata.owner_id=EXCLUDED.owner_id AND photo_metadata.digest=EXCLUDED.digest
        RETURNING captured_at`, [owner,key,expected,date ?? captured,latitude,longitude,camera,meta.width,meta.height]);
      if (!saved.rowCount) throw new ConflictException('Photo index changed');
      if (album) {
        const name = Array.from(album.split('/').pop()?.trim() || 'Takeout').slice(0,120).join('');
        // Never add imports to an existing shared album, even if originally created here.
        const mapped = await tx.query(`SELECT id,share_hash IS NOT NULL OR EXISTS(
          SELECT 1 FROM album_readers WHERE album_id=albums.id) AS shared
          FROM albums WHERE owner_id=$1 AND takeout_path=$2 FOR UPDATE`,[owner,album]);
        if (mapped.rows[0]?.shared) throw new ConflictException('Imported album is shared');
        const target = mapped.rows[0] ?? (await tx.query(
          'INSERT INTO albums(owner_id,name,takeout_path) VALUES($1,$2,$3) RETURNING id',[owner,name,album])).rows[0];
        await tx.query('INSERT INTO album_photos(owner_id,album_id,item_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
          [owner,target.id,id]);
      }
      const actual = saved.rows[0].captured_at?.getTime();
      return {id, dateConflict: !!date && (date.getTime() !== actual || (!!captured && captured.getTime() !== actual))};
    });
  }

  @Get('photos/:id/image')
  async image(@Req() req: Request, @Param('id') id: string, @Query('size') size?: string, @Query('version') version?:string) {
    if (size !== undefined && size !== '320' && size !== '960') throw new BadRequestException('Unsupported preview size');
    return thumbnail((await account(req)).id, id, size, version);
  }

  @Get('albums')
  async albums(@Req() req: Request) {
    return (await db.query('SELECT id, name, share_hash IS NOT NULL AND (link_until IS NULL OR link_until>now()) AS shared, link_until AS "expiresAt" FROM albums WHERE owner_id=$1 ORDER BY name', [(await account(req)).id])).rows;
  }

  @Post('albums')
  async create(@Req() req: Request, @Body() body: { name?: string }) {
    const owner = (await account(req)).id;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!name || name.length>120 || name.includes('\0')) throw new BadRequestException('Provide an album name');
    return (await db.query('INSERT INTO albums(owner_id,name) VALUES($1,$2) RETURNING id, name', [owner,name])).rows[0];
  }

  @Put('albums/:id/photos/:file')
  @HttpCode(204)
  async add(@Req() req: Request, @Param('id') id: string, @Param('file') file: string) {
    const owner = (await account(req)).id;
    const item = await liveItem(db,owner,requiredId(file));
    if (item?.kind !== 'file' || !/\.(jpe?g|png|webp|gif)$/i.test(item.name)) unavailable();
    const album = await db.query('SELECT id FROM albums WHERE owner_id=$1 AND id=$2',[owner,requiredId(id)]);
    if (!album.rowCount) unavailable();
    await db.query('INSERT INTO album_photos(owner_id,album_id,item_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[owner,id,file]);
  }

  @Delete('albums/:id/photos/:file')
  @HttpCode(204)
  async remove(@Req() req: Request, @Param('id') id: string, @Param('file') file: string) {
    const owner = (await account(req)).id;
    await db.query('DELETE FROM album_photos WHERE owner_id=$1 AND album_id=$2 AND item_id=$3',[owner,requiredId(id),requiredId(file)]);
  }

  @Delete('albums/:id')
  @HttpCode(204)
  async deleteAlbum(@Req() req: Request, @Param('id') id: string) {
    const owner = (await account(req)).id;
    await db.query('DELETE FROM albums WHERE owner_id=$1 AND id=$2', [owner, requiredId(id)]);
  }

  @Get('albums/:id/readers')
  async readers(@Req() req: Request, @Param('id') id: string) {
    const owner = (await account(req)).id;
    return (await db.query(`SELECT u.id,u.email FROM album_readers r JOIN albums a ON a.id=r.album_id
      JOIN users u ON u.id=r.reader_id WHERE a.owner_id=$1 AND a.id=$2 ORDER BY u.email`,[owner,requiredId(id)])).rows;
  }

  @Post('albums/:id/readers')
  @HttpCode(204)
  async invite(@Req() req: Request, @Param('id') id: string, @Body() body: { email?: string }) {
    const owner = (await account(req)).id;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || email.length>320) throw new BadRequestException('Enter an email');
    await db.query(`INSERT INTO album_readers(album_id,reader_id)
      SELECT a.id,u.id FROM albums a JOIN users u ON u.email=$3
      WHERE a.owner_id=$1 AND a.id=$2 AND u.id<>a.owner_id ON CONFLICT DO NOTHING`,[owner,requiredId(id),email]);
  }

  @Delete('albums/:id/readers/:reader')
  @HttpCode(204)
  async uninvite(@Req() req: Request, @Param('id') id: string, @Param('reader') reader: string) {
    const owner = (await account(req)).id;
    await db.query(`DELETE FROM album_readers r USING albums a WHERE a.id=r.album_id
      AND a.owner_id=$1 AND a.id=$2 AND r.reader_id=$3`,[owner,requiredId(id),requiredId(reader)]);
  }

  @Get('incoming')
  async incoming(@Req() req: Request) {
    return (await db.query(`SELECT a.id,a.name,u.email,
      ARRAY(SELECT ap.item_id FROM album_photos ap WHERE ap.album_id=a.id ORDER BY ap.item_id) AS ids
      FROM album_readers r JOIN albums a ON a.id=r.album_id JOIN users u ON u.id=a.owner_id
      WHERE r.reader_id=$1 ORDER BY a.name`,[(await account(req)).id])).rows;
  }

  @Get('incoming/:id/:file')
  async received(@Req() req: Request, @Param('id') id: string, @Param('file') file: string) {
    const reader = (await account(req)).id;
    const result = await db.query(`SELECT p.owner_id FROM album_readers r JOIN album_photos p ON p.album_id=r.album_id
      WHERE r.reader_id=$1 AND r.album_id=$2 AND p.item_id=$3`,[reader,requiredId(id),requiredId(file)]);
    if (!result.rowCount) unavailable();
    return thumbnail(result.rows[0].owner_id,file);
  }

  @Post('albums/:id/share')
  async share(@Req() req: Request, @Param('id') id: string, @Body() body: { days?: number }) {
    const days = body?.days;
    if (days !== undefined && ![1,7,30].includes(days)) throw new BadRequestException('Invalid expiry');
    const owner = (await account(req)).id;
    const raw = token();
    const result = await db.query('UPDATE albums SET share_hash=$1,link_until=$4 WHERE owner_id=$2 AND id=$3',[digest(raw),owner,requiredId(id),days ? new Date(Date.now()+days*86400000) : null]);
    if (!result.rowCount) unavailable();
    return { token:raw };
  }

  @Delete('albums/:id/share')
  @HttpCode(204)
  async revoke(@Req() req: Request, @Param('id') id: string) {
    const owner = (await account(req)).id;
    await db.query('UPDATE albums SET share_hash=NULL,link_until=NULL WHERE owner_id=$1 AND id=$2',[owner,requiredId(id)]);
  }

  @Post('public/albums')
  @HttpCode(200)
  @Header('Referrer-Policy','no-referrer')
  async open(@Body() body: {token?: string}, @Query('image') image?: string) {
    const album = await sharedAlbum(body?.token);
    if (image) {
      const member = await db.query('SELECT 1 FROM album_photos WHERE album_id=$1 AND item_id=$2',[album.id,requiredId(image)]);
      if (!member.rowCount) unavailable();
      return thumbnail(album.owner_id,image);
    }
    const photos = (await db.query(visiblePhotos,[album.owner_id])).rows.filter(row=>row.albums.includes(album.id));
    return { name:album.name, ids:photos.map(row=>row.id) };
  }
}
