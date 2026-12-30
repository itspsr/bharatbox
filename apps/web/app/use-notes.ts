'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, request } from './api';
import { finishPending, notesWorkspace, replaceSaved, savePending, similar, syncable, rejectPending, resolveRejected, type Note, type NoteInput, type NotesWorkspace, type PendingNote } from './notes-store';

function issue(error: unknown) {
  return error instanceof Error ? error.message : 'Could not sync notes.';
}

export function useNotes(account: string) {
  const [workspace, setWorkspace] = useState<NotesWorkspace>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(true);
  const mounted = useRef(false);
  const running = useRef(false);
  const requested = useRef(false);

  const sync = useCallback(async () => {
    if (!navigator.onLine) return;
    if (running.current) {
      requested.current = true;
      return;
    }
    running.current = true;
    setBusy(true);
    setError('');
    try {
      do {
        requested.current = false;
        const server = await request<Note[]>('notes');
        let local = await notesWorkspace(account, current => ({ ...current, saved: server }));
        if (!mounted.current) return;
        setWorkspace(local);
        while (navigator.onLine && mounted.current) {
          const item = local.pending.find(syncable);
          if (!item) break;
          const endpoint = 'notes/' + encodeURIComponent(item.id);
          const known = local.saved.find(note => note.id === item.id);
          try {
            let result: Note | null = null;
            if (item.input) {
              result = await request<Note>(endpoint, 'PUT', { ...item.input, revision: item.revision });
            } else if (item.revision || known) {
              await request(endpoint + '?revision=' + (item.revision || known?.revision), 'DELETE');
            }
            local = await notesWorkspace(account, current => finishPending(current, item, result));
          } catch (failure) {
            if (!(failure instanceof ApiError && failure.code === 'NOTE_CONFLICT' && failure.payload && 'current' in failure.payload)) {
              if (!item.input && failure instanceof ApiError && failure.status === 404) {
                local = await notesWorkspace(account, current => finishPending(current, item, null));
                if (mounted.current) setWorkspace(local);
                continue;
              }
              if(failure instanceof ApiError&&[400,403,404,409,413,422].includes(failure.status)){
                local=await notesWorkspace(account,current=>rejectPending(current,item));
                if(mounted.current)setWorkspace(local);
                continue;
              }
              throw failure;
            }
            const latest = failure.payload.current as Note | null;
            local = await notesWorkspace(account, current => {
              if ((!item.input && !latest) || (item.input && latest && similar(item.input, latest))) {
                return finishPending(current, item, latest);
              }
              const pending = current.pending.find(candidate => candidate.id === item.id);
              const updated = replaceSaved(current, item.id, latest);
              return pending ? savePending(updated, { ...pending, conflict: latest }) : updated;
            });
          }
          if (mounted.current) setWorkspace(local);
        }
      } while (requested.current && navigator.onLine && mounted.current);
    } catch (failure) {
      if (mounted.current && navigator.onLine) setError(issue(failure));
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [account]);

  useEffect(() => {
    mounted.current = true;
    const updateConnection = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void sync();
    };
    notesWorkspace(account).then(result => {
      if (!mounted.current) return;
      setWorkspace(current => current ?? result);
      updateConnection();
    }).catch(failure => { if (mounted.current) setError(issue(failure)); });
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    window.addEventListener('focus', updateConnection);
    return () => {
      mounted.current = false;
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      window.removeEventListener('focus', updateConnection);
    };
  }, [account, sync]);

  async function persist(id: string, input: NoteInput | null, expectedRevision: number) {
    try {
      const editedAt = new Date().toISOString();
      const operation = crypto.randomUUID();
      const result = await notesWorkspace(account, current => {
        const previous = current.pending.find(note => note.id === id);
        if(previous?.rejected||previous?.conflict!==undefined)throw new Error('Resolve the earlier unsynced note change first.');
        const revision = previous?.revision ?? expectedRevision;
        return savePending(current, { id, operation, revision, editedAt, input, conflict: previous?.conflict });
      });
      if (mounted.current) {
        setWorkspace(result);
        setError('');
        void sync();
      }
      return true;
    } catch (failure) {
      if (mounted.current) setError(issue(failure));
      return false;
    }
  }

  async function resolve(item: PendingNote, keepLocal: boolean) {
    try {
      const result = await notesWorkspace(account, current => {
        const latest = current.pending.find(note => note.operation === item.operation);
        if(!latest)return current;
        if(latest.rejected)return resolveRejected(current,latest,keepLocal);
        if(latest.conflict===undefined)return current;
        const server = latest.conflict;
        // A removed server note retains its ID so stale writes cannot resurrect it.
        if (keepLocal && !server && latest.input) {
          const cleared = finishPending(current, latest, null);
          return savePending(cleared, { ...latest, id: crypto.randomUUID(), operation: crypto.randomUUID(), revision: 0, conflict: undefined });
        }
        return keepLocal
          ? savePending(current, { ...latest, operation: crypto.randomUUID(), revision: server?.revision ?? 0, conflict: undefined })
          : finishPending(current, latest, server);
      });
      if (mounted.current) {
        setWorkspace(result);
        void sync();
      }
    } catch (failure) {
      if (mounted.current) setError(issue(failure));
    }
  }

  async function restoreDeleted(id:string,input:NoteInput,revision:number){
    try{
      if(!navigator.onLine||running.current)throw new Error('Wait for notes to sync before restoring.');
      const saved=await request<Note>('notes/'+encodeURIComponent(id)+'/restore','POST',{...input,revision});
      const local=await notesWorkspace(account,current=>replaceSaved(current,id,saved));
      if(mounted.current)setWorkspace(local);
      void sync();return true;
    }catch(failure){if(mounted.current)setError(issue(failure));return false;}
  }

  return { workspace, busy, online, error, sync, persist, resolve, restoreDeleted };
}
