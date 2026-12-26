import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {decode,isBlurhashValid} from 'blurhash';
import {derivePhoto} from '../apps/api/src/media-derivatives';
test('photo derivatives make bounded WebP variants, preserve source and report real metadata',async()=>{
  const source=await sharp({create:{width:1200,height:800,channels:3,background:'#284c56'}}).png().toBuffer();
  const hash=createHash('sha256').update(source).digest('hex');
  const result=await derivePhoto(source);
  assert.equal(result.digest,hash);assert.equal(createHash('sha256').update(source).digest('hex'),hash);
  const small=await sharp(result.small).metadata(),large=await sharp(result.large).metadata();
  assert.equal(small.format,'webp');assert.equal(small.width,320);
  assert.equal(large.format,'webp');assert.equal(large.width,960);
  assert.equal(result.width,1200);assert.match(result.color,/^#[0-9a-f]{6}$/);
  assert.equal(isBlurhashValid(result.blurhash).result,true);
  assert.equal(decode(result.blurhash,16,16).byteLength,1024);
  await assert.rejects(derivePhoto(Buffer.from('not an image')));
});
