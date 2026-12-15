import {
  BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, NotFoundException,
  Param, Post, Put, Query, Req, StreamableFile, UnsupportedMediaTypeException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import sharp from 'sharp';
import { photoTags } from './photo-tags';
import { db, account } from './request-auth';
import { digest, token } from './security';
import { requiredId, liveItem } from './drive';
import { readObject } from './storage';

const visibleFiles = `WITH RECURSIVE visible AS (
  SELECT id, kind, name, object_key, bytes FROM drive_items
  WHERE owner_id = $1 AND parent_id IS NULL AND trashed_at IS NULL
  UNION ALL
  SELECT c.id, c.kind, c.name, c.object_key, c.bytes FROM drive_items c
    JOIN visible p ON c.parent_id = p.id
    WHERE c.owner_id = $1 AND c.trashed_at IS NULL
)
SELECT v.id, v.name, v.bytes, m.captured_at AS "capturedAt", m.camera, m.latitude, m.longitude,
       m.width, m.height, m.digest, f.created_at AS "uploadedAt",
       ARRAY(SELECT tag FROM photo_labels WHERE owner_id=$1 AND item_id=v.id ORDER BY tag) AS labels,
       ARRAY(SELECT album_id FROM album_photos WHERE owner_id=$1 AND item_id=v.id) AS albums
FROM visible v
JOIN drive_file_versions f ON f.item_id=v.id AND f.object_key=v.object_key
LEFT JOIN photo_metadata m ON m.owner_id=$1 AND m.object_key=v.object_key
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

async function thumbnail(owner: string, id: string) {
  const { image } = await photo(owner, id);
  const jpeg = await image.rotate().resize(960, 960, { fit: 'inside', withoutEnlargement: true }).jpeg({quality: 82}).toBuffer()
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
  async collections(@Req() req: Request) {
    const {id}=await account(req);
    const result=await db.query(visibleFiles + ` AND (
      (lower(v.name) ~ '[.](jpg|jpeg|png|webp|gif)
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

  @Get('photos/:id/image')
  async image(@Req() req: Request, @Param('id') id: string) {
    return thumbnail((await account(req)).id, id);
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
 AND v.bytes BETWEEN 1 AND 33554432)
      OR lower(v.name) ~ '[.](mp4|m4v|webm|mov|avi|mkv|3gp|pdf|docx?|xlsx?|pptx?|txt|csv|odt|rtf)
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

  @Get('photos/:id/image')
  async image(@Req() req: Request, @Param('id') id: string) {
    return thumbnail((await account(req)).id, id);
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
)
      ORDER BY f.created_at DESC,v.id`,[id]);
    return result.rows.map(row=>{
      const labels:string[]=row.labels;
      const media=/\.(mp4|m4v|webm|mov|avi|mkv|3gp)$/i.test(row.name) ? 'video'
        : /\.(jpg|jpeg|png|webp|gif)$/i.test(row.name) ? 'photo' : 'document';
      const manual=[...labels];
      if(media==='photo'){
        if(/selfie|front[_ -]?cam/i.test(row.name)) labels.push('selfies');
        if(row.height>row.width || /portrait/i.test(row.name)) labels.push('portraits');
        if(/^(scan|receipt|document|invoice)/i.test(row.name)) labels.push('documents');
      }
      return {...row,media,manual,labels:[...new Set(labels)]};
    });
  }

  @Put('collections/:id/:tag')
  @HttpCode(204)
  async label(@Req() req:Request,@Param('id') id:string,@Param('tag') tag:string,@Body() body:{enabled?:boolean}){
    const owner=(await account(req)).id;
    if(!['favourites','selfies','portraits','documents'].includes(tag)||typeof body?.enabled!=='boolean')
      throw new BadRequestException('Invalid collection');
    const file=await liveItem(db,owner,requiredId(id));
    if(file?.kind!=='file') unavailable();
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

  @Get('photos/:id/image')
  async image(@Req() req: Request, @Param('id') id: string) {
    return thumbnail((await account(req)).id, id);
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
