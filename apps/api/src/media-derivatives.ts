import sharp from 'sharp';
import {encode} from 'blurhash';
import {createHash} from 'node:crypto';
import {photoTags} from './photo-tags';

export const maxMediaBytes=32*1024*1024;
const maxPixels=50000000;
const allowed=new Set(['jpeg','png','gif','webp']);

export async function derivePhoto(data:Buffer){
  if(!data.length||data.length>maxMediaBytes)throw new Error('Unsupported image');
  const magic=data.subarray(0,12).toString('hex');
  if(!/^(?:ffd8ff|89504e470d0a1a0a|47494638(?:37|39)61|52494646.{8}57454250)/.test(magic))throw new Error('Unsupported image');
  const image=sharp(data,{limitInputPixels:maxPixels});
  const meta=await image.metadata();
  if(!meta.format||!allowed.has(meta.format)||!meta.width||!meta.height)throw new Error('Unsupported image');
  const small=await image.clone().rotate().resize(320,320,{fit:'inside',withoutEnlargement:true}).webp({quality:74}).toBuffer();
  const large=await image.clone().rotate().resize(960,960,{fit:'inside',withoutEnlargement:true}).webp({quality:78}).toBuffer();
  if(small.length>1048576||large.length>1048576)throw new Error('Thumbnail exceeds limit');
  const {data:pixel}=await image.clone().rotate().resize(1,1,{fit:'fill'}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const color='#'+pixel.subarray(0,3).toString('hex');
  const {data:sample,info}=await image.clone().rotate().resize(32,32,{fit:'fill'}).toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const blurhash=encode(new Uint8ClampedArray(sample),info.width,info.height,4,3);
  return {small,large,color,blurhash,digest:createHash('sha256').update(data).digest('hex'),width:meta.width,height:meta.height,...photoTags(meta.exif)};
}
