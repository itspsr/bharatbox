import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { photoTags } from '../apps/api/src/photo-tags';

test('Photo index reads camera, time and signed GPS from a JPEG', async () => {
  const jpeg = await sharp({ create: { width: 2, height: 3, channels: 3, background: '#346693' } })
    .withExif({
      IFD0: { Make: 'Camera', Model: 'Model A' },
      IFD2: { DateTimeOriginal: '2024:01:02 12:34:56' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '12/1 30/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '36/1 0/1 0/1' },
    }).jpeg().toBuffer();
  const meta = await sharp(jpeg).metadata();
  assert.deepEqual(photoTags(meta.exif), {
    camera: 'Camera Model A', captured: new Date('2024-01-02T12:34:56Z'), latitude: 12.5, longitude: -36,
  });
});

test('Absent and truncated TIFF information gives no private metadata', () => {
  for (const data of [undefined, Buffer.from('MM'), Buffer.from('49492a00ffffffff', 'hex')]) {
    assert.deepEqual(photoTags(data), { captured: null, camera: null, latitude: null, longitude: null });
  }
});
