import { StreamableFile, UnsupportedMediaTypeException } from '@nestjs/common';
import { extname } from 'node:path';
import type { Readable } from 'node:stream';

const textLimit = 512 * 1024;
const imageLimit = 8 * 1024 * 1024;
const textExtensions = new Set(['.txt', '.md', '.csv', '.tsv', '.json', '.log']);

function unavailable(): never {
  throw new UnsupportedMediaTypeException('Preview unavailable. Download the file to open it.');
}

function imageType(data: Buffer) {
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  const variant = data.toString('ascii', 0, 6);
  if (variant === 'GIF87a' || variant === 'GIF89a') return 'image/gif';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

type Preview = { text: string } | StreamableFile;

export async function safePreview(name: string, size: string | number, read: () => Promise<Readable>): Promise<Preview> {
  const bytes = Number(size);
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > imageLimit) unavailable();
  const text = textExtensions.has(extname(name).toLowerCase());
  const cap = text ? textLimit : imageLimit;
  if (bytes > cap) unavailable();

  const stream = await read();
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += buffer.length;
    if (length > cap) unavailable();
    chunks.push(buffer);
  }
  if (length !== bytes) unavailable();

  const data = Buffer.concat(chunks, length);
  if (text) {
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(data) };
    } catch {
      unavailable();
    }
  }
  const type = imageType(data);
  if (!type) unavailable();
  return new StreamableFile(data, { type, length });
}

export function attachmentDisposition(name: string) {
  const encoded = encodeURIComponent(Buffer.from(name, 'utf8').toString('utf8'))
    .replace(/['()*]/g, symbol => '%' + symbol.charCodeAt(0).toString(16).toUpperCase());
  return "attachment; filename=\"download\"; filename*=UTF-8''" + encoded;
}
