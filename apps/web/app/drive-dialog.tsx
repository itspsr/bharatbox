'use client';

import {useWorkspaceText} from './workspace-language';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function DriveDialog({ title, children, onClose, busy = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean }) {
  const tr=useWorkspaceText();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="panel fixed inset-0 m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-xl rounded-2xl p-5 text-inherit backdrop:bg-black/50 md:p-7"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <h3 id={heading} className="break-all text-xl font-semibold">{title}</h3>
        <button type="button" disabled={busy} onClick={onClose}>{tr("Close")}</button>
      </div>
      {children}
    </dialog>
  );
}
