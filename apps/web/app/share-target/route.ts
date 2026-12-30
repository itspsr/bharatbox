import { allowedShareRequest, readSharedFiles, saveSharedFile } from './upload-shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
let active = 0;
const result = (status: string, saved=0, failed=0) => new Response(null, {
  status:303, headers:{Location:'/share-target/result?status='+status+'&saved='+saved+'&failed='+failed,'Cache-Control':'no-store'},
});

export async function POST(request: Request) {
  const origin = process.env.PUBLIC_ORIGIN ?? 'http://localhost:8080';
  if (!allowedShareRequest(request, origin)) return result('invalid');
  const cookie = request.headers.get('cookie');
  if (!cookie) return result('signin');
  if (active >= 2) return result('busy');
  active++;
  try {
    const root = (process.env.API_ORIGIN ?? 'http://127.0.0.1:4000')+'/api/';
    const api: typeof fetch = (path, init) => fetch(root+path, {
      ...init, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(120000),
      headers:{...init?.headers, cookie, origin},
    });
    const account = await api('account');
    if (account.status === 401) return result('signin');
    if (!account.ok) return result('unavailable');
    let files;
    try { files = await readSharedFiles(request); }
    catch (error) { return result(error instanceof Error && error.message === 'size' ? 'size' : 'invalid'); }
    let saved = 0;
    for (const file of files) if (await saveSharedFile(file,api)) saved++;
    return result(saved === files.length ? 'success' : 'partial', saved, files.length-saved);
  } catch { return result('unavailable'); }
  finally { active--; }
}
