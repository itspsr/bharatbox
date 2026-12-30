import { spawnSync } from "node:child_process";
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
const base = process.env.TEST_ORIGIN ?? 'http://localhost:8080';

async function request(path, { method = 'GET', body, cookie, status = 200 } = {}) {
  const headers = { Origin: base };
  if (cookie) headers.Cookie = cookie;
  if (body) headers['Content-Type'] = Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json';
  const response = await fetch(base + '/api/' + path, {
    method,
    headers,
    body: body && (Buffer.isBuffer(body) ? body : JSON.stringify(body)),
  });
  assert.equal(response.status, status, `${method} /api/${path} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

function cookieFrom(response) {
  const header = response.headers.get('set-cookie');
  assert.ok(header, 'Expected a cookie');
  return header.split(';')[0];
}

async function signUp() {
  const response = await request('auth/signup', {
    method: 'POST', body: { email: randomUUID() + '@example.test', password: randomUUID() }, status: 201,
  });
  return cookieFrom(response);
}

async function folder(cookie, name, parent) {
  return (await request('drive/folders', { method: 'POST', body: { name, parent }, cookie, status: 201 })).json();
}

async function upload(cookie, { name, content, parent, fileId }) {
  const start = await request('drive/uploads', {
    method: 'POST', body: { name, bytes: content.length, parent, fileId }, cookie, status: 201,
  });
  const { id } = await start.json();
  await request(`drive/uploads/${id}/parts/1`, { method: 'PUT', body: content, cookie, status: 204 });
  const complete = await request(`drive/uploads/${id}/complete`, { method: 'POST', cookie });
  return complete.json();
}

test('Private indexing, duplicate detection, scoped album previews and revocation', async () => {
  const cookie = await signUp();
  const other = await signUp();
  const parent = (await folder(cookie, 'Photos')).id;
  const content = await sharp({create:{width:32, height:64, channels:3, background:'#2255ff'}})
    .withExif({ IFD0: { Make:'Camera' } }).jpeg().toBuffer();
  const file = await upload(cookie, { name:'A.jpg', content, parent });
  const copy = await upload(cookie, { name:'B.jpg', content });
  for (const {id} of [file,copy]) await request('photos/' + id + '/index', { cookie, method:'POST' });
  const photos = await (await request('photos', { cookie })).json();
  assert.equal(photos.length, 2);
  assert.equal(photos[0].camera, 'Camera');
  assert.match(photos[0].digest, /^[a-f0-9]{64}$/);
  assert.equal(photos[1].digest, photos[0].digest);
  assert.deepEqual(await (await request('photos',{ cookie:other })).json(), []);
  await request('photos/' + file.id + '/image', { cookie:other, status:404 });
  const favourite='collections/'+file.id+'/favourites';
  await request(favourite,{cookie,method:'PUT',body:{enabled:true},status:204});
  const collections=await (await request('collections',{cookie})).json();
  assert.deepEqual(collections.find(row=>row.id===file.id).labels,['favourites','portraits']);
  assert.deepEqual(await (await request('collections',{cookie:other})).json(),[]);
  const archive='collections/'+file.id+'/archived';
  await request(archive,{cookie:other,method:'PUT',body:{enabled:true},status:404});
  await request(archive,{cookie,method:'PUT',body:{enabled:true},status:204});
  let archived=(await (await request('collections',{cookie})).json()).find(row=>row.id===file.id);
  assert.equal(archived.archived,true);
  assert.deepEqual(archived.folders,['Photos']);
  assert.ok(archived.labels.includes('archived'));
  assert.equal((await (await request('photos',{cookie})).json()).find(row=>row.id===file.id).archived,true);
  // Archive is discovery-only, not a permission change or deletion.
  await request('photos/'+file.id+'/image',{cookie});
  await request(archive,{cookie,method:'PUT',body:{enabled:false},status:204});
  archived=(await (await request('collections',{cookie})).json()).find(row=>row.id===file.id);
  assert.equal(archived.archived,false);
  assert.ok(!archived.labels.includes('archived'));
  await request('photos/'+file.id+'/image?size=1024',{cookie,status:400});
  const screenshot=(await folder(cookie,'Screenshots')).id;
  const wide=await sharp({create:{width:900,height:500,channels:3,background:'#2255ff'}}).jpeg().toBuffer();
  const screenshotFile=await upload(cookie,{name:'sample.jpg',content:wide,parent:screenshot});
  const fullList=await (await request('collections',{cookie})).json();
  const ids=[];
  let cursor=null;
  do {
    const page=await (await request('collections?limit=1'+(cursor?'&after='+cursor:''),{cookie})).json();
    assert.equal(page.items.length,1);
    ids.push(page.items[0].id);
    cursor=page.next;
    assert.ok(ids.length<=fullList.length);
  } while(cursor);
  assert.deepEqual(ids,fullList.map(x=>x.id));
  await request('collections?limit=501',{cookie,status:400});
  await request('collections?limit=2&after=oops',{cookie,status:400});
  const smallImage=await request('photos/'+screenshotFile.id+'/image?size=320',{cookie});
  const smallMeta=await sharp(Buffer.from(await smallImage.arrayBuffer())).metadata();
  assert.equal(smallMeta.width,320);
  assert.equal(smallMeta.format,'webp');
  const progressive=await request('photos/'+screenshotFile.id+'/image',{cookie});
  assert.equal((await sharp(Buffer.from(await progressive.arrayBuffer())).metadata()).isProgressive,true);
  await request('photos/'+screenshotFile.id+'/image?version='+randomUUID(),{cookie,status:404});
  assert.equal(smallMeta.exif,undefined);
  assert.ok((await (await request('collections',{cookie})).json()).find(row=>row.id===screenshotFile.id).labels.includes('screenshots'));

  await request(favourite,{cookie,method:'PUT',body:{enabled:false},status:204});
  const album = await (await request('albums', { cookie, method:'POST', body:{name:'Trip'}, status:201 })).json();
  const path = 'albums/' + album.id;
  await request(path + '/photos/' + file.id, { method:'PUT', cookie:other, status:404 });
  await request(path + '/photos/' + file.id, { method:'PUT', cookie, status:204 });
  const reader = await (await request('account',{cookie:other})).json();
  const image = 'incoming/'+album.id+'/'+file.id;
  await request(image,{cookie:other,status:404});
  await request(path+'/readers',{cookie,method:'POST',body:{email:reader.email},status:204});
  assert.deepEqual((await (await request('incoming',{cookie:other})).json())[0].ids,[file.id]);
  await request(image,{cookie:other});
  await request(path+'/readers/'+reader.id,{cookie,method:'DELETE',status:204});
  await request(image,{cookie:other,status:404});
  await request(path+'/share',{method:'POST',cookie,body:{days:0},status:400});
  const body = await (await request(path + '/share',{ method:'POST', cookie, body:{days:7}, status:201 })).json();
  const open = (image, status = 200) => request('public/albums' + (image ? '?image=' + image : ''), { method:'POST', body, status });
  assert.deepEqual(await (await open()).json(), { name:'Trip', ids:[file.id] });
  const jpg = await open(file.id);
  assert.equal(jpg.headers.get('content-type'), 'image/jpeg');
  const meta = await sharp(Buffer.from(await jpg.arrayBuffer())).metadata();
  assert.equal(meta.exif, undefined);
  assert.equal(meta.width, 32);
  await open(copy.id,404);
  await request('drive/items/' + parent + '/trash', { cookie, method:'POST', status:204 });
  await open(file.id,404);
  assert.deepEqual(await (await open()).json(), { name:'Trip', ids:[] });
  await request(path + '/share', { method:'DELETE', cookie, status:204 });
  await open(null,404);
  await request(path, { method:'DELETE', cookie, status:204 });
  assert.deepEqual(await (await request('albums', { cookie })).json(), []);

  // A nested file already in Drive should not be uploaded again or exposed across accounts.
  const hash = data => createHash('sha256').update(data).digest('hex');
  const metadata = {digest:hash(wide), fingerprint:hash(hash(wide)), album:'Google Photos/Family',
    capturedAt:'2023-04-10T09:00:00.000Z'};
  const ingest = async (who, data=metadata, status=200) => (await request('photos/takeout',
    {cookie:who, method:'POST', body:data, status})).json();
  await ingest(undefined,metadata,401);
  assert.deepEqual(await ingest(other),{needsUpload:true});
  await ingest(cookie,{...metadata,capturedAt:'2023-02-30T00:00:00.000Z'},400);
  await ingest(cookie,{...metadata,digest:hash('different')},409);
  assert.deepEqual(await ingest(cookie),{id:screenshotFile.id,dateConflict:false});
  assert.deepEqual(await ingest(cookie),{id:screenshotFile.id,dateConflict:false});
  assert.equal((await ingest(cookie,{...metadata,capturedAt:'2019-01-01T00:00:00.000Z'})).dateConflict,true);
  const albums = await (await request('albums',{cookie})).json();
  assert.equal(albums.length,1);
  assert.equal(albums[0].name,'Family');
  const row = (await (await request('photos',{cookie})).json()).find(item=>item.id===screenshotFile.id);
  assert.equal(row.capturedAt,metadata.capturedAt);
  assert.equal(row.digest,hash(wide));
  assert.deepEqual(row.albums,[albums[0].id]);
  assert.deepEqual(await (await request('albums',{cookie:other})).json(),[]);
  await request('albums/'+albums[0].id+'/share',{method:'POST',cookie,body:{days:1},status:201});
  await ingest(cookie,metadata,409);

  // Reuse the isolated test account. Pass its ephemeral session only via stdin.
  const run = spawnSync('python3',['-m','scripts.takeout_smoke'],{
    input:JSON.stringify({base, cookie:other, content:wide.toString('base64')}),
    encoding:'utf8', timeout:60000,
  });
  assert.equal(run.status,0,run.stderr);
  const imported = await (await request('photos',{cookie:other})).json();
  assert.equal(imported.length,1);
  assert.equal(imported[0].digest,hash(wide));
  assert.equal(imported[0].capturedAt,'2024-01-01T00:00:00.000Z');
  assert.equal(imported[0].albums.length,2);
  const downloaded = await request('drive/files/'+imported[0].id,{cookie:other});
  assert.equal(hash(Buffer.from(await downloaded.arrayBuffer())),hash(wide));
});
