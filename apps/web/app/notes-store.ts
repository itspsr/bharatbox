export type NoteBlock = { text: string; type: 'paragraph' | 'check'; checked?: boolean; bold?: boolean; italic?: boolean };
export type NoteInput = { title: string; blocks: NoteBlock[]; tags: string[]; pinned: boolean };
export type Note = NoteInput & { id: string; revision: number; updatedAt: string };

export type PendingNote = {
  id: string;
  operation: string;
  revision: number;
  editedAt: string;
  input: NoteInput | null;
  conflict?: Note | null;
};

export type NotesWorkspace = { saved: Note[]; pending: PendingNote[] };
const emptyWorkspace = (): NotesWorkspace => ({ saved: [], pending: [] });

function openNotes() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('bharatbox-notes', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('accounts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function notesWorkspace(account: string, change?: (workspace: NotesWorkspace) => NotesWorkspace) {
  const db = await openNotes();
  try {
    return await new Promise<NotesWorkspace>((resolve, reject) => {
      const tx = db.transaction('accounts', change ? 'readwrite' : 'readonly');
      const store = tx.objectStore('accounts');
      let workspace: NotesWorkspace;
      tx.oncomplete = () => resolve(workspace);
      tx.onabort = () => reject(tx.error ?? new Error('Could not save notes on this device.'));
      const request = store.get(account);
      request.onsuccess = () => {
        try {
          const current = request.result ?? emptyWorkspace();
          workspace = change ? change(current) : current;
          if (change) store.put(workspace, account);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}

export function savePending(workspace: NotesWorkspace, update: PendingNote): NotesWorkspace {
  return {
    ...workspace,
    pending: [...workspace.pending.filter(note => note.id !== update.id), update],
  };
}

export function replaceSaved(workspace: NotesWorkspace, id: string, note: Note | null): NotesWorkspace {
  return {
    ...workspace,
    saved: [...workspace.saved.filter(candidate => candidate.id !== id), ...(note ? [note] : [])],
  };
}

export function finishPending(workspace: NotesWorkspace, operation: PendingNote, result: Note | null): NotesWorkspace {
  const updated = replaceSaved(workspace, operation.id, result);
  const newer = workspace.pending.find(candidate => candidate.id === operation.id && candidate.operation !== operation.operation);
  if (newer) return savePending(updated, { ...newer, revision: result?.revision ?? 0 });
  return { ...updated, pending: updated.pending.filter(candidate => candidate.id !== operation.id) };
}

export function visibleNotes(workspace: NotesWorkspace) {
  const pendingIds = new Set(workspace.pending.map(note => note.id));
  const changes = workspace.pending.flatMap(({ id, revision, editedAt, input }) => input
    ? [{ ...input, id, revision, updatedAt: editedAt }] : []);
  return [...workspace.saved.filter(note => !pendingIds.has(note.id)), ...changes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}

export function similar(input: NoteInput, note: Note) {
  return input.title === note.title && input.pinned === note.pinned &&
    JSON.stringify(input.tags) === JSON.stringify(note.tags) &&
    input.blocks.length === note.blocks.length &&
    input.blocks.every((block, index) => {
      const other = note.blocks[index];
      return block.type === other.type && block.text === other.text && Boolean(block.bold) === Boolean(other.bold) &&
        Boolean(block.italic) === Boolean(other.italic) && Boolean(block.checked) === Boolean(other.checked);
    });
}
