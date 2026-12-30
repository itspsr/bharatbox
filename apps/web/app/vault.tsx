'use client';

import {useWorkspaceText} from './workspace-language';
import { useState, type FormEvent } from 'react';
import { request } from './api';
import { transmit, type PendingUpload } from './upload';
import { newRecoveryKey, seal, unseal, vaultLimit, streamLimit, stageVault, folderCache } from './vault-crypto';

function download(file: File) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function Vault({ onChange }: { onChange: () => void }) {
  const tr=useWorkspaceText();
  const [mode, setMode] = useState('protect');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const protect = mode === 'protect';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file') as File;
    const password = String(data.get('password') ?? '');
    const key = data.get('key') as File | null;
    let cleanup: (()=>Promise<void|undefined>)|undefined;
    setBusy(true);
    setStatus('Processing locally…');
    try {
      if (key && key.size > 128) throw new Error('Invalid recovery key');
      const folder=data.has('resume')&&!protect?await (window as unknown as Window & {showDirectoryPicker:(options:{mode:string})=>Promise<FileSystemDirectoryHandle>}).showDirectoryPicker({mode:'readwrite'}):undefined;
      const recovery = key ? (await key.text()).trim() : '';
      if (!protect) {
        const credential = key ? { recovery } : { password };
        if(['BBV2','BBV3'].includes(await file.slice(0,4).text())){
          const staged=await stageVault(file,credential,undefined,folder?folderCache(folder):undefined);
          download(staged.file);
          setTimeout(staged.remove,60000);
          if(staged.cleanupPending)return setStatus('Download started. Delete remaining readable parts from your recovery folder.');
        }else download(await unseal(file,credential));
        setStatus('Decrypted copy sent to Downloads. Store it securely.');
      } else {
        if (file.size > streamLimit) return setStatus('Choose a file up to 4 GiB.');
        if (password !== data.get('confirm')) return setStatus('Passphrases do not match.');
        const staged=file.size>vaultLimit?await stageVault(file,{password},{password,recovery}):undefined;
        cleanup=staged?.remove;
        const encrypted = staged?.file ?? await seal(file, password, recovery);
        const created = await request<Pick<PendingUpload, 'id' | 'partBytes'>>('drive/uploads', 'POST',
          { name: encrypted.name, bytes: encrypted.size });
        try {
          await transmit(encrypted, { ...created, name: encrypted.name, parent_id: null,
            bytes: String(encrypted.size), parts: [] }, value => setStatus('Uploading encrypted copy ' + value + '%'));
          await request('drive/uploads/' + created.id + '/complete', 'POST');
        } catch {
          await request('drive/uploads/' + created.id, 'DELETE').catch(() => undefined);
          throw new Error('Upload failed');
        } finally {
          onChange();
        }
        setStatus('Encrypted copy saved in Drive root as ' + encrypted.name + '. Your original is unchanged.');
      }
      form.reset();
    } catch {
      setStatus(protect ? 'Unable to save. Check your recovery key, quota and connection.'
        : 'Unable to decrypt. Check your file and credential.');
    } finally {
      await cleanup?.();
      setBusy(false);
    }
  }

  return <section className="panel grid gap-4 rounded-xl p-5">
    <h2 className="text-xl font-semibold">{tr("Private vault")}</h2>
    <p>{tr("Encrypt up to 4 GiB in this browser before uploading to Drive. Retry with the same original, password and recovery file after interruption. Allow twice the file size in browser storage. Open new large files with v2.3 or later. Keep your original until you verify recovery.")}</p>
    <p>{tr("Either your passphrase or your recovery key can unlock a copy. Keep the key offline and separate from Drive. Losing both permanently locks your files.")}</p>
    <label className="grid gap-1">{tr("Action")}
      <select disabled={busy} value={mode} onChange={event => { setMode(event.target.value); setStatus(''); }}>
        <option value="protect">{tr("Encrypt and upload")}</option>
        <option value="password">{tr("Decrypt with passphrase")}</option>
        <option value="recover">{tr("Decrypt with recovery key")}</option>
      </select>
    </label>
    {protect ? <div>
      <p>{tr("First time? Download a new key, then select it below. Reuse a saved key for future files.")}</p>
      <button disabled={busy} onClick={() => download(new File([newRecoveryKey()], 'bharatbox-' + crypto.randomUUID() + '.bbkey'))}>{tr("Download new recovery key")}</button>
    </div> : <p>{tr("Download the .bbvault file from Drive, then choose it here. Decryption stays on this device.")}</p>}
    <p>{tr("Large files may use over 500 MiB of browser memory. Keep the original and allow twice its size in free space.")}</p>
    <form key={mode} onSubmit={submit} autoComplete="off">
      <fieldset disabled={busy} className="grid gap-4">
        {!protect && <label><input type="checkbox" name="resume" disabled={typeof window==='undefined'||!('showDirectoryPicker' in window)} />{" "}{tr("Resume large-file recovery in a private folder (supported desktop browsers only). This saves readable parts. Never choose a shared or synced folder. After interruption, select the same folder and file. Delete remaining parts if you cancel.")}</label>}
        <label className="grid gap-1">{protect ? 'Original file' : 'Encrypted file'}
          <input required name="file" type="file" accept={protect ? undefined : '.bbvault'} />
        </label>
        {mode !== 'password' && <label className="grid gap-1">{tr("Saved recovery key")}
          <input required name="key" type="file" accept=".bbkey" />
        </label>}
        {mode !== 'recover' && <label className="grid gap-1">{tr("Vault passphrase (12+ characters)")}<input required name="password" type="password" autoComplete="new-password" minLength={12} />
        </label>}
        {protect && <label className="grid gap-1">{tr("Confirm vault passphrase")}
          <input required name="confirm" type="password" autoComplete="new-password" minLength={12} />
        </label>}
        <button className="primary">{protect ? 'Encrypt and upload' : 'Decrypt and download'}</button>
      </fieldset>
    </form>
    <p className="break-all" role="status">{status}</p>
  </section>;
}
