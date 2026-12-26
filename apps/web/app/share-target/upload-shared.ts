// Bounded, authenticated form handling. Never persist incoming content or cookies here.
export const MAX_SHARE_BYTES = 32 * 1024 * 1024;
export const MAX_FILES = 10;
const media = new Set(['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif',
  'video/mp4','video/quicktime','video/webm','application/pdf','text/plain']);

export function allowedShareRequest(request: Request, origin: string) {
  const site = request.headers.get('sec-fetch-site');
  const supplied = request.headers.get('origin');
  return (!site || site === 'same-origin' || site === 'none') &&
    (supplied === origin || (!supplied && site === 'none') || (supplied === 'null' && site === 'none')) &&
    /^multipart\/form-data\s*;/i.test(request.headers.get('content-type') ?? '');
}

export async function readSharedFiles(request: Request) {
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > MAX_SHARE_BYTES)) throw new Error('size');
  if (!request.body) throw new Error('invalid');
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_SHARE_BYTES) throw new Error('size');
      chunks.push(new Uint8Array(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const form = await new Response(new Blob(chunks), {headers:{'Content-Type':request.headers.get('content-type')!}}).formData();
  const entries = Array.from(form.entries());
  if (!entries.length || entries.length > MAX_FILES || entries.some(([key,value]) =>
    key !== 'files' || typeof value === 'string' || !media.has(value.type.toLowerCase()) ||
    !value.size || value.name.length > 255 || /[\\/\x00-\x1f\x7f]/.test(value.name) || !value.name.trim())) throw new Error('invalid');
  return entries.map(([,value])=>value as File);
}

type Fetch = typeof fetch;
export async function saveSharedFile(file: File, api: Fetch) {
  let id: string | undefined;
  try {
    const start = await api('drive/uploads', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:file.name,bytes:file.size})});
    if (!start.ok) throw new Error('upload');
    const {id:uploadId,partBytes} = await start.json();
    if (typeof uploadId !== 'string' || !/^[a-f0-9-]{36}$/i.test(uploadId) || !Number.isSafeInteger(partBytes) || partBytes < 1 || partBytes > 8*1024*1024) throw new Error('upload');
    id = uploadId;
    for (let start = 0; start < file.size; start += partBytes) {
      const response = await api('drive/uploads/'+id+'/parts/'+(start/partBytes+1),{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:file.slice(start,start+partBytes)});
      if (!response.ok) throw new Error('upload');
    }
    const response = await api('drive/uploads/'+id+'/complete',{method:'POST'});
    if (!response.ok) throw new Error('upload');
    return true;
  } catch {
    // API cancels only unfinished sessions. A lost completion response cannot delete a committed file.
    if (id) await api('drive/uploads/'+id,{method:'DELETE'}).catch(()=>{});
    return false;
  }
}
