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
