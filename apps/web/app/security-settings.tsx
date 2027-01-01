'use client';

import {useWorkspaceText} from './workspace-language';
import { ConnectPhone } from './connect-phone';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { request, type Account } from './api';
import { WebdavSettings } from './webdav-settings';
import { AiSettings } from './ai-settings';
import { AdminHealth } from './admin-health';
import { QuotaSettings } from './quota-settings';

type Enrollment = { secret: string; uri: string };
type Session = { id: string; createdAt: string; expiresAt: string; current: boolean; device?:string|null; lastSeenAt?:string|null };

type Props = {
  account: Account;
  onAccountChange: (account: Account) => void;
  onSignOut: () => void;
};

function dateLabel(date: string) {
  return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function SecuritySettings({ account, onAccountChange, onSignOut }: Props) {
  const tr=useWorkspaceText();
  const [version,showVersion]=useState('');
  async function checkVersion(){
    showVersion('Checking…');
    try{
      const r=await fetch('https://api.github.com/repos/itspsr/bharatbox/releases?per_page=10',{referrerPolicy:'no-referrer',credentials:'omit'});
      if(!r.ok)throw Error();
      const releases:{tag_name:string}[]=await r.json();
      showVersion(releases.find(x=>/^v\d+\.\d+\.\d+$/.test(x.tag_name))?.tag_name || 'No numbered workspace release found');
    }catch{showVersion('Update check unavailable');}
  }
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
  const [activity, setActivity] = useState<{sequence: string; category: string; operation: string; recordedAt: string}[]>([]);
  const [sessions, setSessions] = useState<Session[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function loadSessions() {
    return request<Session[]>('auth/sessions');
  }

  useEffect(() => {
    let active = true;
    loadSessions().then(result => { if (active) setSessions(result); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>, work: (values: FormData) => Promise<void>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void action(() => work(values));
  }

  let controls: ReactNode;
  if (recoveryCodes) {
    controls = (
      <div aria-labelledby="recovery-heading" className="grid gap-3">
        <h4 id="recovery-heading" className="text-lg font-semibold">{tr("Recovery codes")}</h4>
        <p>{tr("Store these codes somewhere safe before closing this screen. Each code can be used once to sign in.")}</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {recoveryCodes.map(code => <li key={code}><code>{code}</code></li>)}
        </ul>
        <button className="primary justify-self-start" onClick={() => setRecoveryCodes(undefined)}>{tr("Done saving codes")}</button>
      </div>
    );
  } else if (account.totp_enabled) {
    controls = (
      <form className="grid max-w-md gap-3" onSubmit={event => submit(event, async values => {
        await request('auth/totp/disable', 'POST', { password: values.get('password'), code: values.get('code') });
        onAccountChange({ ...account, totp_enabled: false });
        setSessions(await loadSessions());
      })}>
        <p>{tr("Two-factor authentication is enabled.")}</p>
        <label className="grid gap-1">{tr("Password")}<input name="password" type="password" autoComplete="current-password" required /></label>
        <label className="grid gap-1">{tr("Authenticator or recovery code")}<input name="code" maxLength={64} autoComplete="one-time-code" required /></label>
        <button disabled={busy} className="primary justify-self-start">{tr("Disable two-factor authentication")}</button>
      </form>
    );
  } else if (enrollment) {
    controls = (
      <form className="grid max-w-md gap-3" onSubmit={event => submit(event, async values => {
        const result = await request<{ recoveryCodes: string[] }>('auth/totp/enable', 'POST', { code: values.get('code') });
        setRecoveryCodes(result.recoveryCodes);
        setEnrollment(undefined);
        onAccountChange({ ...account, totp_enabled: true });
        setSessions(await loadSessions());
      })}>
        <p>{tr("Add the setup key to your authenticator app, then enter the six-digit code it generates.")}</p>
        <label className="grid gap-1">{tr("Setup key")}<input readOnly value={enrollment.secret} className="font-mono" /></label>
        {enrollment.uri.startsWith('otpauth://totp/') && <a href={enrollment.uri} className="underline">{tr("Open authenticator app")}</a>}
        <label className="grid gap-1">{tr("Authenticator code")}<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required /></label>
        <div className="flex flex-wrap gap-2">
          <button disabled={busy} className="primary">{tr("Enable two-factor authentication")}</button>
          <button disabled={busy} type="button" onClick={() => { setEnrollment(undefined); setError(''); }}>{tr("Close setup")}</button>
        </div>
      </form>
    );
  } else {
    controls = (
      <form className="grid max-w-md gap-3" onSubmit={event => submit(event, async values => {
        setEnrollment(await request<Enrollment>('auth/totp/setup', 'POST', { password: values.get('password') }));
      })}>
        <label className="grid gap-1">{tr("Password")}<input name="password" type="password" autoComplete="current-password" required /></label>
        <button disabled={busy} className="primary justify-self-start">{tr("Set up two-factor authentication")}</button>
      </form>
    );
  }

  return (
    <section className="panel rounded-2xl p-5 md:p-8" aria-labelledby="security-heading">
      <h2 id="security-heading" className="mb-5 text-2xl font-semibold">{tr("Security settings")}</h2>
      <div className="account-card">
        <strong>{account.email}</strong>
        <p>{account.is_admin?'Administrator':'Personal account'} · {(Number(account.used_bytes)/1048576).toFixed(1)} of {(Number(account.quota_bytes)/1048576).toFixed(1)} MiB</p>
        <progress aria-label={tr("Account storage")} max={Math.max(1,Number(account.quota_bytes))} value={Number(account.used_bytes)}/>
      </div>
      <details className="my-5">
        <summary>Ghar se bahar bhi backup chahiye?</summary>
        <p>1 · Phone aur computer par <a href="https://tailscale.com/download" target="_blank" rel="noreferrer">Tailscale</a> install karke apna private network join karo.</p>
        <p>2 · Computer par <a href="https://itspsr.github.io/bharatbox/server.html">setup guide</a> se private address chalu karo. Sirf apne devices ko access do.</p>
        <p>3 · Naye address se sign in karke neeche ka QR scan karo. Phone par backup folder chuno.</p>
      </details>
      <ConnectPhone />
      <WebdavSettings/>
      <AiSettings/>
      {account.is_admin&&<AdminHealth/>}
      <details className="my-4"><summary>{tr("BharatBox · Updates")}</summary>
        <p>Check karne par browser GitHub se release list maangega. Update se pehle backup lo.</p>
        <button onClick={checkVersion}>{tr("Check GitHub releases")}</button> <span role="status">{version}</span>
        <a className="underline" href="https://github.com/itspsr/bharatbox/releases" rel="noreferrer" target="_blank">{tr("Release notes")}</a>
      </details>
      {error && <p role="alert" className="mb-4">{error}</p>}
      <section className="mb-8" aria-labelledby="totp-heading">
        <h3 id="totp-heading" className="mb-3 text-lg font-semibold">{tr("Two-factor authentication")}</h3>
        {controls}
      </section>
      <section aria-labelledby="sessions-heading">
        <h3 id="sessions-heading" className="mb-3 text-lg font-semibold">{tr("Active sessions")}</h3>
        {sessions?.some(session=>!session.current)&&<button disabled={busy} onClick={()=>void action(async()=>{if(!window.confirm('Sign out all other devices?'))return;await request('auth/sessions','DELETE');setSessions(await loadSessions());})}>{tr("Revoke all other sessions")}</button>}
        {sessions ? (
          <ul className="grid gap-3">
            {sessions.map(session => (
              <li className="panel flex flex-wrap items-center justify-between gap-3 rounded-lg p-3" key={session.id}>
                <div>
                  <p className="font-medium">{session.current ? 'Current session' : 'Signed-in session'}</p>
                  <p className="text-sm">{session.device??'Older session'}{session.lastSeenAt?' · Last seen '+dateLabel(session.lastSeenAt):''}</p>
                  <p className="text-sm">{tr("Started")}{" "}{dateLabel(session.createdAt)} · Expires {dateLabel(session.expiresAt)}</p>
                </div>
                {!session.current && <button className="underline" disabled={busy} onClick={() => void action(async () => {
                  await request('auth/sessions/' + encodeURIComponent(session.id), 'DELETE');
                  setSessions(current => current?.filter(candidate => candidate.id !== session.id));
                })}>{tr("Revoke session")}</button>}
              </li>
            ))}
          </ul>
        ) : <p role="status">{error ? 'Could not load sessions.' : 'Loading sessions…'}</p>}
        {sessions?.length === 0 && <button className="underline" onClick={onSignOut}>{tr("Return to sign in")}</button>}
      </section>
      <section>
        <h3 className="font-semibold">{tr("Account activity")}</h3>
        <p>{tr("Last 100 changes, including automated updates.")}</p>
        <button className="underline" disabled={busy} onClick={() => void action(async () => {
          setActivity(await request<typeof activity>('auth/activity'));
        })}>{tr("Load latest activity")}</button>
        <ol>{activity.map(row => <li key={row.sequence}>
          {dateLabel(row.recordedAt)} · {row.category.replaceAll('_', ' ')} · {row.operation.toLowerCase()}
        </li>)}</ol>
      </section>
      {account.is_admin && <QuotaSettings />}
      <footer className="mt-6 border-t pt-4 text-sm">
        <h3 className="font-semibold">{tr("About BharatBox")}</h3>
        <a className="inline-block py-2 underline underline-offset-4" href="https://github.com/itspsr/bharatbox" target="_blank" rel="noopener noreferrer">{tr("Enjoying BharatBox? Star it on GitHub")}</a>
      </footer>
    </section>
  );
}
