'use client';

import {useWorkspaceText} from './workspace-language';
import { useEffect, useState, type FormEvent } from 'react';
import { request } from './api';
import { DriveDialog } from './drive-dialog';
import { driveItemPath, type Item } from './drive-model';

type Share = { downloadLimit?: number; downloads: number; id: string; expiresAt: string | null; createdAt: string; passwordProtected: boolean };

export function ShareDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const tr=useWorkspaceText();
  const endpoint = driveItemPath(item) + '/shares';
  const [shares, setShares] = useState<Share[]>();
  const [created, setCreated] = useState<{ id: string; link: string }>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating,setCreating]=useState(false);

  useEffect(() => {
    let active = true;
    request<Share[]>(endpoint).then(result => { if (active) setShares(result); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [endpoint]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = values.get('password');
    const expiration = values.get('expiresAt');
    void action(async () => {
      setCreating(true);
      try{
      const result = await request<Share & { token: string }>(endpoint, 'POST', {
        ...(values.get('limit') ? { downloadLimit: Number(values.get('limit')) } : {}),
        ...(password ? { password } : {}),
        ...(typeof expiration === 'string' && expiration ? { expiresAt: new Date(expiration).toISOString() } : {}),
      });
      setCreated({ id: result.id, link: window.location.origin + '/share' + (values.has('credit') ? '?credit=1' : '') + '#' + result.token });
      setShares(current => [result, ...(current ?? [])]);
      form.reset();
      setMessage('Share created. Undo revokes this new link.');
      }finally{setCreating(false);}
    });
  }

  function revoke(share:Share){
    void action(async()=>{
      const before=shares??[];
      setShares(current=>current?.filter(candidate=>candidate.id!==share.id));
      try{
        await request('drive/shares/'+encodeURIComponent(share.id),'DELETE');
        setCreated(current=>current?.id===share.id?undefined:current);
        setMessage('Link revoked.');
      }catch(error){
        setShares(before);
        throw error;
      }
    });
  }

  return (
    <DriveDialog title={'Share ' + item.name} onClose={onClose} busy={busy}>
      {error && <p role="alert" className="mb-3">{error}</p>}
      <p className="mb-3">{tr("Anyone with an unprotected share link may open it if the server is reachable. Prefer a password and expiry for public links.")}</p>
      <form className="mb-4 grid gap-3" onSubmit={create}>
        <label className="grid gap-1">{tr("Optional share password")}
          <input type="password" name="password" minLength={12} maxLength={128} autoComplete="new-password" />
        </label>
        <label className="grid gap-1">{tr("Optional expiration")}
          <input type="datetime-local" name="expiresAt" />
        </label>
        <label className="grid gap-1">{tr("Download limit (optional)")}
          <input type="number" min="1" max="10000" name="limit" placeholder={tr("Unlimited")} />
          <small>{tr("Counts started downloads, including interrupted transfers. Limited links disable previews.")}</small>
        </label>
        <label><input type="checkbox" name="credit" />{" "}{tr("Show Powered by BharatBox on this link")}</label>
        <button className="primary justify-self-start" disabled={busy || !shares}>{tr("Create share link")}</button>
      </form>
      {created && <div className="mb-4 grid gap-2">
        <label className="grid gap-1">{tr("Share link")}
          <input readOnly value={created.link} onFocus={event => event.currentTarget.select()} />
        </label>
        <p className="text-sm">{tr("Save the link now. BharatBox displays it once.")}</p>
        <button disabled={busy} onClick={()=>{const row=shares?.find(share=>share.id===created.id);if(row)revoke(row);}}>{tr("Undo share creation")}</button>
        {typeof navigator !== 'undefined' && navigator.clipboard && (
          <button type="button" className="justify-self-start underline" onClick={() => void navigator.clipboard.writeText(created.link)
            .then(() => setMessage('Link copied.'))
            .catch(() => setMessage('Select and copy the link above.'))}>{tr("Copy link")}</button>
        )}
      </div>}
      {message && <p role="status" className="mb-3">{message}</p>}
      <h4 className="mb-2 font-semibold">{tr("Share links")}</h4>
      {creating&&<p role="status">{tr("Creating share… Link available after confirmation.")}</p>}
      {shares ? shares.length ? (
        <ul className="grid gap-2">
          {shares.map(share => (
            <li className="panel flex flex-wrap items-center justify-between gap-2 rounded-lg p-3" key={share.id}>
              <div className="text-sm">
                <p>{share.passwordProtected ? 'Password protected' : 'Anyone with the link'}</p>
                {share.downloadLimit && <p>{share.downloads} / {share.downloadLimit}{" "}{tr("downloads")}</p>}
                <p>{share.expiresAt ? 'Expires ' + new Date(share.expiresAt).toLocaleString() : 'No expiration'}</p>
              </div>
              <button disabled={busy} onClick={()=>revoke(share)}>{tr("Revoke link")}</button>
            </li>
          ))}
        </ul>
      ) : <p>{tr("No share links yet.")}</p> : !error && <p role="status">{tr("Loading share links…")}</p>}
    </DriveDialog>
  );
}
