import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { attachmentDisposition, safePreview } from '../apps/api/src/preview';

const source = (data: Buffer) => () => Promise.resolve(Readable.from([data]));

test('preview preserves UTF-8 text and refuses unsafe media and invalid UTF-8', async () => {
  const text = Buffer.from('<script>ignored as text</script> हिन्दी');
  assert.deepEqual(await safePreview('public-note.txt', text.length, source(text)), { text: text.toString() });
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
  await assert.rejects(safePreview('markup.svg', svg.length, source(svg)), { status: 415 });
  await assert.rejects(safePreview('public-note.txt', 2, source(Buffer.from([0xc0, 0xaf]))), { status: 415 });
  await assert.rejects(safePreview('large.txt', 512 * 1024 + 1, () => {
    assert.fail('Do not fetch files over the format limit');
  }), { status: 415 });
});

test('preview serves only a recognized explicit image MIME type and guards object size mismatches', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jNxoAAAAASUVORK5CYII=', 'base64');
  const response = await safePreview('image.png', png.length, source(png));
  assert.ok('getHeaders' in response);
  assert.equal(response.getHeaders().type, 'image/png');
  await assert.rejects(safePreview('image.png', png.length - 1, source(png)), { status: 415 });
  const html = Buffer.from('<script>alert(1)</script>');
  await assert.rejects(safePreview('image.png', html.length, source(html)), { status: 415 });
});

test('attachment disposition percent-encodes header separators and Unicode', () => {
  assert.equal(attachmentDisposition("résumé '(1)\r\n.txt"),
    "attachment; filename=\"download\"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%27%281%29%0D%0A.txt");
});
