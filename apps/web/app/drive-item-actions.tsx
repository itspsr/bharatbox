'use client';

import {useWorkspaceText} from './workspace-language';
import { useEffect, useState, type FormEvent } from 'react';
import { request } from './api';
import { DriveDialog } from './drive-dialog';
import { driveFilePath, driveItemPath, type Item } from './drive-model';
import { FolderPicker } from './folder-picker';

export type Operation = 'rename' | 'move' | 'trash' | 'restore' | 'versions' | 'share' | 'preview';
type ChangeOperation = Exclude<Operation, 'versions' | 'share' | 'preview'>;
const title = { rename: 'Rename', move: 'Move', trash: 'Move to trash', restore: 'Restore' };

export function ChangeItemDialog({ item, operation, onClose, onChange, onOptimistic }: {
  item: Item;
  operation: ChangeOperation;
  onClose: () => void;
  onChange: (result:Item|undefined) => void;
  onOptimistic?: (item: Item, operation: 'rename'|'trash'|'move'|'restore', name?:string) => () => void;
}) {
  const tr=useWorkspaceText();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [chooseDestination, setChooseDestination] = useState(false);

  async function change(work: () => Promise<Item|undefined>, optimistic?: {operation:'rename'|'trash'|'move'|'restore';name?:string}) {
    setError('');
    setBusy(true);
    const rollback = optimistic ? onOptimistic?.(item,optimistic.operation,optimistic.name) : undefined;
    try {
      const result=await work();
      onChange(result);
    } catch (failure) {
      rollback?.();
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get('name');
    void change(() => request<Item>(driveItemPath(item), 'PATCH', { name,revision:item.revision }),typeof name==='string'&&name.trim()?{operation:'rename',name:name.normalize('NFC').trim()}:undefined);
  }

  function place(parent?: string | null) {
    const body = {revision:item.revision,...(parent === undefined ? {} : { parent })};
    void change(() => operation === 'move'
      ? request<Item>(driveItemPath(item), 'PATCH', body)
      : request<Item>(driveItemPath(item) + '/restore', 'POST', body),operation==='restore'?{operation:'restore'}:parent!==item.parent_id?{operation:'move'}:undefined);
  }

  return (
    <DriveDialog title={title[operation] + ' ' + item.name} onClose={onClose} busy={busy}>
      {error && <p role="alert" className="mb-3">{error}</p>}
      <fieldset disabled={busy}>
        {operation === 'rename' && (
          <form className="grid gap-3" onSubmit={rename}>
            <label className="grid gap-1">{tr("New name")}<input name="name" required maxLength={255} defaultValue={item.name} /></label>
            <button className="primary justify-self-start">{tr("Save name")}</button>
          </form>
        )}
        {operation === 'trash' && (
          <div className="grid gap-3">
            <p>{item.kind === 'folder' ? 'This folder and its contents will move to Trash.' : 'This file will move to Trash.'}</p>
            <button className="primary justify-self-start" onClick={() => void change(() => request<undefined>(driveItemPath(item) + '/trash', 'POST',{revision:item.revision}),{operation:'trash'})}>{tr("Move to trash")}</button>
          </div>
        )}
        {operation === 'restore' && !chooseDestination && (
          <div className="flex flex-wrap gap-3">
            <button className="primary" onClick={() => place()}>{tr("Restore to original folder")}</button>
            <button onClick={() => setChooseDestination(true)}>{tr("Choose another folder")}</button>
          </div>
        )}
        {(operation === 'move' || chooseDestination) && (
          <FolderPicker excludedId={item.id} onSelect={place} actionLabel={operation === 'move' ? 'Move here' : 'Restore here'} />
        )}
      </fieldset>
    </DriveDialog>
  );
}

type Version = { id: string; bytes: string; created_at: string; current: boolean };

export function VersionsDialog({ item, onClose, onChange, onUpload, uploading, progress, revision, uploadError }: {
  item: Item;
  onClose: () => void;
  onChange: () => void;
  onUpload: (file: File, item: Item) => void;
  uploading: boolean;
  progress?: number;
  revision: number;
  uploadError: string;
}) {
  const tr=useWorkspaceText();
  const [versions, setVersions] = useState<Version[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const endpoint = driveFilePath(item) + '/versions';

  useEffect(() => {
    let active = true;
    request<Version[]>(endpoint).then(result => { if (active) setVersions(result); })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [endpoint, revision]);

  async function restore(id: string) {
    setBusy(true);
    setError('');
    try {
      await request(endpoint + '/' + encodeURIComponent(id) + '/restore', 'POST');
      setVersions(await request<Version[]>(endpoint));
      onChange();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <DriveDialog title={'Version history for ' + item.name} onClose={onClose} busy={busy || uploading}>
      {(error || uploadError) && <p role="alert" className="mb-3">{error || uploadError}</p>}
      <label className="mb-4 grid gap-1">{tr("Upload new version")}
        <input type="file" disabled={busy || uploading} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onUpload(file, item);
        }} />
      </label>
      {progress !== undefined && <progress aria-label={tr("Version upload progress")} value={progress} max={100} className="mb-3 w-full" />}
      {versions ? (
        <ul className="grid gap-3">
          {versions.map(version => (
            <li className="panel rounded-lg p-3" key={version.id}>
              <p className="font-medium">{version.current ? 'Current version' : 'Previous version'}</p>
              <p className="text-sm">{new Date(version.created_at).toLocaleString()} · {BigInt(version.bytes).toLocaleString()} bytes</p>
              <div className="flex flex-wrap items-center gap-2">
                <a download className="p-2 underline" href={'/api/' + endpoint + '/' + encodeURIComponent(version.id)}>{tr("Download version")}</a>
                {!version.current && <button disabled={busy || uploading} onClick={() => void restore(version.id)}>{tr("Restore version")}</button>}
              </div>
            </li>
          ))}
        </ul>
      ) : !error && <p role="status">{tr("Loading versions…")}</p>}
    </DriveDialog>
  );
}
