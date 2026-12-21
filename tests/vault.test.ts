import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newRecoveryKey, seal, unseal } from '../apps/web/app/vault-crypto';

test('vault hides filenames and restores binary content using either credential', async () => {
  const password = crypto.randomUUID();
  const recovery = newRecoveryKey();
  const file = new File([Uint8Array.of(0, 255, 3)], 'निजी data.bin');
  const sealed = await seal(file, password, recovery);
  assert.ok(!(await sealed.text()).includes(file.name));
  assert.ok(!sealed.name.includes(file.name));
  for (const credential of [{ password }, { recovery }]) {
    const result = await unseal(sealed, credential);
    assert.equal(result.name, file.name);
    assert.deepEqual(await result.arrayBuffer(), await file.arrayBuffer());
  }
  await assert.rejects(unseal(sealed, { recovery: newRecoveryKey() }));
  await assert.rejects(unseal(sealed, { password: crypto.randomUUID() }));
  const bytes = new Uint8Array(await sealed.arrayBuffer());
  for (const index of [0, 12, 60, 109, bytes.length - 1]) {
    const corrupted = bytes.slice();
    corrupted[index] ^= 1;
    await assert.rejects(unseal(new Blob([corrupted]), { recovery }));
  }
});

test('vault validates credentials and filename before upload', async () => {
  const file = new File([], 'empty');
  await assert.rejects(seal(file, 'short', newRecoveryKey()));
  await assert.rejects(seal(file, crypto.randomUUID(), 'bad key'));
  await assert.rejects(seal(new File([], '../private'), crypto.randomUUID(), newRecoveryKey()));
});

test('streaming Vault supports both credentials and rejects partial or changed chunks', async()=>{
  const {sealStream,openStream}=await import('../apps/web/app/vault-crypto');
  const recovery=newRecoveryKey(),password=crypto.randomUUID();
  const input=new File([new Uint8Array(4194304),'end'],'sample.pdf');
  const parts:Uint8Array<ArrayBuffer>[]=[];
  await sealStream(input,password,recovery,async b=>{parts.push(b)});
  assert.equal(parts.length,3);
  for(const credential of [{password},{recovery}]){
    let n=0;
    assert.equal(await openStream(new Blob(parts),credential,async b=>{n+=b.length}),'sample.pdf');
    assert.equal(n,input.size);
  }
  const discard=async()=>{};
  await assert.rejects(openStream(new Blob(parts.slice(0,2)),{recovery},discard));
  parts[2][0]^=1;
  await assert.rejects(openStream(new Blob(parts),{recovery},discard));
});

test('Vault rejects a full disk, retries with a fresh envelope and preserves legacy empty files',async()=>{
  const {sealStream,openStream}=await import('../apps/web/app/vault-crypto');
  const file=new File(['test bytes'],'test.txt'),password=crypto.randomUUID(),recovery=newRecoveryKey();
  let writes=0;
  await assert.rejects(sealStream(file,password,recovery,async()=>{
    if(++writes===2)throw new DOMException('Disk full','QuotaExceededError');
  }),{name:'QuotaExceededError'});
  const parts:Uint8Array<ArrayBuffer>[]=[];
  await sealStream(file,password,recovery,async b=>{parts.push(b)});
  const restored:Uint8Array<ArrayBuffer>[]=[];
  await openStream(new Blob(parts),{recovery},async b=>{restored.push(b)});
  assert.equal(await new Blob(restored).text(),await file.text());
  const legacy=await seal(new File([],'empty.txt'),password,recovery);
  assert.equal((await unseal(legacy,{recovery})).size,0);
});

test('BBV3 resumes committed chunks after quota failure, rejects swapped chunks and modified sources',async()=>{
  const {checkpointSeal,openStream}=await import('../apps/web/app/vault-crypto');
  const parts=new Map<number,Uint8Array<ArrayBuffer>>();
  const cache={get:async(i:number)=>parts.get(i),put:async(i:number,b:Uint8Array<ArrayBuffer>)=>{assert.ok(!parts.has(i));parts.set(i,b);}};
  const bytes=new Uint8Array(4194305);
  const file=new File([bytes],'example.bin');
  const auth={password:crypto.randomUUID(),recovery:newRecoveryKey()};
  await assert.rejects(checkpointSeal(file,auth,async()=>{if(parts.has(0))throw Error('quota');},cache),/quota/);
  bytes[1]=1;
  await assert.rejects(checkpointSeal(new File([bytes],file.name),auth,async()=>{},cache),/changed/);
  const output:BlobPart[]=[];
  await checkpointSeal(file,auth,async b=>{output.push(b);},cache);
  let size=0;
  assert.equal(await openStream(new Blob(output),{recovery:auth.recovery},async b=>{size+=b.length;}),file.name);
  assert.equal(size,file.size);
  await assert.rejects(openStream(new Blob([output[0],output[2],output[1]]),auth,async()=>{}));
});

test('restore receipts survive interruption and reject changed parts and ciphertext',async()=>{
  const {sealStream,openStream}=await import('../apps/web/app/vault-crypto');
  const raw=new Uint8Array(4194304+11);
  raw[0]=11;raw[4194304]=42;
  const auth={password:crypto.randomUUID(),recovery:newRecoveryKey()};
  const encrypted:BlobPart[]=[];
  await sealStream(new File([raw],'family.bin'),auth.password,auth.recovery,async data=>{encrypted.push(data);});
  const cipher=new Blob(encrypted);
  const files=new Map<string,Uint8Array<ArrayBuffer>>();
  let writes=0;
  const cache={
    async read(k:string){return files.get(k)?.slice();},
    async save(k:string,data:Uint8Array<ArrayBuffer>){files.set(k,data.slice());writes++;},
    async remove(k:string){files.delete(k);}
  };
  await assert.rejects(openStream(cipher,auth,async()=>{throw Error('disk full');},{cache,used:[]}),/disk full/);
  assert.equal(writes,2);
  const recovered:BlobPart[]=[];
  const state={cache,used:[] as string[]};
  await openStream(cipher,{recovery:auth.recovery},async b=>{recovered.push(b);},state);
  assert.equal(writes,4);
  assert.deepEqual(new Uint8Array(await new Blob(recovered).arrayBuffer()),raw);
  files.get(state.used[1])![0]^=1;
  await openStream(cipher,auth,async b=>{assert.notEqual(b[0],10);},{cache,used:[]});
  assert.equal(writes,6);
  const changed=new Blob([cipher.slice(0,-1),Uint8Array.of(new Uint8Array(await cipher.slice(-1).arrayBuffer())[0]^1)]);
  await assert.rejects(openStream(changed,auth,async()=>{},{cache,used:[]}));
  await assert.rejects(openStream(cipher,{password:'invalid'},async()=>{},{cache,used:[]}));
});
