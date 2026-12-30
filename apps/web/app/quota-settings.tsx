'use client';
import {useWorkspaceText} from './workspace-language';

import { useEffect, useState, type FormEvent } from 'react';
import { request } from './api';

type QuotaUser = { id: string; email: string; quota_bytes: string; used_bytes: string };
type QuotaPage = { users: QuotaUser[]; nextCursor: string | null };

function loadUsers(cursor?: string) {
  return request<QuotaPage>('admin/users' + (cursor ? '?after=' + encodeURIComponent(cursor) : ''));
}

export function QuotaSettings() {
  const tr=useWorkspaceText();
  const [users, setUsers] = useState<QuotaUser[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'saving'>('loading');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    loadUsers().then(result => {
      if (!active) return;
      setUsers(result.users);
      setCursor(result.nextCursor);
    }).catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setState('ready'); });
    return () => { active = false; };
  }, []);

  async function action(work: () => Promise<void>) {
    setState('saving');
    setError('');
    setMessage('');
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally {
      setState('ready');
    }
  }

  function save(event: FormEvent<HTMLFormElement>, user: QuotaUser) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void action(async () => {
      const updated = await request<QuotaUser>('admin/users/' + encodeURIComponent(user.id) + '/quota', 'PATCH', {
        quotaBytes: values.get('quotaBytes'),
      });
      setUsers(current => current.map(candidate => candidate.id === user.id ? updated : candidate));
      setMessage('Quota saved for ' + updated.email);
    });
  }

  return (
    <section className="mt-8" aria-labelledby="quota-heading">
      <h3 id="quota-heading" className="mb-3 text-lg font-semibold">{tr("Storage quotas")}</h3>
      {error && <p role="alert" className="mb-3">{error}</p>}
      {message && <p role="status" className="mb-3">{message}</p>}
      {state === 'loading' && <p role="status">{tr("Loading accounts…")}</p>}
      <ul className="grid gap-3">
        {users.map(user => (
          <li className="panel rounded-lg p-3" key={user.id}>
            <p className="break-all font-medium">{user.email}</p>
            <p className="my-2 text-sm">{BigInt(user.used_bytes).toLocaleString()}{" "}{tr("bytes used")}</p>
            <form className="flex flex-wrap items-end gap-2" onSubmit={event => save(event, user)}>
              <label className="grid gap-1">{tr("Quota in bytes")}<input key={user.quota_bytes} name="quotaBytes" inputMode="numeric" pattern="[0-9]+" maxLength={19} required defaultValue={user.quota_bytes} />
              </label>
              <button disabled={state !== 'ready'} className="primary">{tr("Save quota")}</button>
            </form>
          </li>
        ))}
      </ul>
      {cursor && <button className="mt-3 underline" disabled={state !== 'ready'} onClick={() => void action(async () => {
        const more = await loadUsers(cursor);
        setUsers(current => [...current, ...more.users]);
        setCursor(more.nextCursor);
      })}>{tr("Load more accounts")}</button>}
    </section>
  );
}
