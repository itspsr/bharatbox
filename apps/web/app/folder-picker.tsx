'use client';
import {useWorkspaceText} from './workspace-language';

import { useEffect, useState } from 'react';
import { loadItems, type Folder, type Item } from './drive-model';

export function FolderPicker({ excludedId, onSelect, actionLabel }: {
  excludedId: string;
  onSelect: (parent: string | null) => void;
  actionLabel: string;
}) {
  const tr=useWorkspaceText();
  const [path, setPath] = useState<Folder[]>([]);
  const destination = path.at(-1);
  const currentId = destination?.id;
  const [selection, setSelection] = useState<{ parent?: string; folders: Item[]; error?: string }>();
  const ready = !!selection && selection.parent === currentId;

  useEffect(() => {
    let active = true;
    loadItems(currentId).then(items => {
      if (active) setSelection({ parent: currentId, folders: items.filter(item => item.kind === 'folder' && item.id !== excludedId) });
    }).catch(error => {
      if (active) setSelection({ parent: currentId, folders: [], error: error.message });
    });
    return () => { active = false; };
  }, [currentId, excludedId]);

  return (
    <div className="grid gap-3">
      <p className="text-sm">{tr("Destination:")}{" "}{destination?.name ?? 'Drive'}</p>
      <nav aria-label={tr("Destination folder")} className="flex flex-wrap">
        <button type="button" disabled={!destination} onClick={() => setPath([])}>{tr("Drive root")}</button>
        {path.map((folder, index) => (
          <button type="button" key={folder.id} disabled={folder.id === currentId} onClick={() => setPath(path.slice(0, index + 1))}>
            / {folder.name}
          </button>
        ))}
      </nav>
      {!ready ? <p role="status">{tr("Loading folders…")}</p> : selection.error ? (
        <p role="alert">{selection.error}</p>
      ) : selection.folders.length ? (
        <ul className="grid gap-2">
          {selection.folders.map(folder => (
            <li className="panel rounded-lg" key={folder.id}>
              <button type="button" className="w-full break-all text-left" onClick={() => setPath([...path, folder])}>{folder.name}</button>
            </li>
          ))}
        </ul>
      ) : <p>{tr("No subfolders here.")}</p>}
      <button type="button" disabled={!ready || !!selection.error} className="primary justify-self-start" onClick={() => onSelect(currentId ?? null)}>{actionLabel}</button>
    </div>
  );
}
