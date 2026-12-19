'use client';

import { useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ApiError, request } from '../api';
import { FilePreview } from '../file-preview';

type Grant = { limited?: boolean; grantId: string; name: string; bytes: string; expiresAt: string | null };

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function hash() {
  return window.location.search + window.location.hash;
}

export function PublicShare() {
  const address = useSyncExternalStore(subscribe, hash, () => undefined);
  const token = address === undefined ? undefined : address.slice(address.indexOf('#') + 1);
  const credit = address?.startsWith('?credit=1#');
  return (
    <section className="panel rounded-2xl p-5 md:p-7">
      {token === undefined ? <p role="status">Loading share link…</p> : /^[A-Za-z0-9_-]{43}$/.test(token) ? (
        <>
          <SharedFile key={token} token={token} />
          {credit && <a className="underline" href="https://itspsr.github.io/bharatbox/" rel="noreferrer" target="_blank">Powered by BharatBox</a>}
        </>
      ) : <h2 className="text-xl font-semibold">Share link unavailable</h2>}
    </section>
  );
}

function open(token: string, password?: FormDataEntryValue | null) {
  return request<Grant>('public/shares/open', 'POST', { token, ...(password ? { password } : {}) });
}

function SharedFile({ token }: { token: string }) {
  const [grant, setGrant] = useState<Grant>();
  const [needsPassword, setNeedsPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    open(token).then(result => { if (active) setGrant(result); }).catch(failure => {
      if (!active) return;
      if (failure instanceof ApiError && failure.code === 'SHARE_PASSWORD_REQUIRED') setNeedsPassword(true);
      else setError('Share link unavailable.');
    });
    return () => { active = false; };
  }, [token]);

  function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = new FormData(form).get('password');
    setBusy(true);
    setError('');
    void open(token, password).then(result => {
      form.reset();
      setGrant(result);
    }).catch(failure => setError(failure.message)).finally(() => setBusy(false));
  }

  if (grant) {
    const endpoint = 'public/shares/grants/' + encodeURIComponent(grant.grantId);
    return (
      <>
        <h2 className="mb-2 break-all text-xl font-semibold">{grant.name}</h2>
        <p className="mb-3 text-sm">{BigInt(grant.bytes).toLocaleString()} bytes</p>
        {grant.limited ? <p>Limited downloads. Starting a download uses one slot.</p> : <FilePreview endpoint={endpoint + '/preview'} name={grant.name} />}
        <a className="mt-4 inline-block underline" download href={'/api/' + endpoint + '/download'}>Download</a>
      </>
    );
  }

  if (needsPassword) {
    return (
      <>
        <h2 className="mb-4 text-xl font-semibold">Open shared file</h2>
        {error && <p role="alert" className="mb-3">{error}</p>}
        <form className="grid gap-3" onSubmit={unlock}>
          <label className="grid gap-1">Share password
            <input name="password" type="password" autoComplete="off" maxLength={128} required />
          </label>
          <button className="primary justify-self-start" disabled={busy}>Open file</button>
        </form>
      </>
    );
  }

  return error ? <p role="alert">{error}</p> : <p role="status">Opening share link…</p>;
}
