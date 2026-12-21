import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { photoTags } from '../apps/api/src/photo-tags';

// Encode one valid TIFF camera model, including the terminating NUL.
function modelTag(model: string, little: boolean) {
  const size = model.length + 1;
  const b = Buffer.alloc(26 + (size > 4 ? size : 0));
  const u16 = (n: number, i: number) => little ? b.writeUInt16LE(n, i) : b.writeUInt16BE(n, i);
  const u32 = (n: number, i: number) => little ? b.writeUInt32LE(n, i) : b.writeUInt32BE(n, i);
  b.write(little ? 'II' : 'MM');
  u16(42, 2);
  u32(8, 4);
  u16(1, 8);
  u16(272, 10);
  u16(2, 12);
  u32(size, 14);
  if (size > 4) u32(26, 18);
  b.write(model, size > 4 ? 26 : 18, 'ascii');
  return b;
}

test('EXIF camera model round trips across byte orders and optional Exif header', () => {
  const names = fc.array(fc.integer({ min: 32, max: 126 }), { minLength: 1, maxLength: 160 })
    .map(chars => String.fromCharCode(...chars));
  fc.assert(fc.property(names, model => {
    const expected = { camera: model.trim().slice(0, 120) || null, captured: null, latitude: null, longitude: null };
    for (const little of [true, false]) {
      const raw = modelTag(model, little);
      assert.deepEqual(photoTags(raw), expected);
      assert.deepEqual(photoTags(Buffer.concat([Buffer.from('Exif\0\0'), raw])), expected);
    }
  }), { numRuns: 500, examples: [['X'], ['ABC'], ['ABCD'], [' '], ['A'.repeat(121)]] });
});
