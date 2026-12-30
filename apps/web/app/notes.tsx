'use client';

import {useWorkspaceText} from './workspace-language';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { DriveDialog } from './drive-dialog';
import { visibleNotes, syncable, type Note, type NoteBlock, type NoteInput, type PendingNote } from './notes-store';
import { Skeleton } from './workspace-loading';
import { useNotes } from './use-notes';

const emptyBlock = (): NoteBlock => ({ type: 'paragraph', text: '' });

function NoteText({ block }: { block: NoteBlock }) {
  const text = block.italic ? <em>{block.text}</em> : block.text;
  return block.bold ? <strong>{text}</strong> : text;
}

function NoteCard({ note, open }: { note: Note; open: () => void }) {
  const tr=useWorkspaceText();
  return (
    <li className="panel grid content-start gap-3 rounded-xl p-4">
      <div className="flex items-start justify-between gap-2">
        <button className="break-all px-0 text-left text-lg font-semibold underline" onClick={open}>{note.title}</button>
        {note.pinned && <span className="p-2 text-sm">{tr("Pinned")}</span>}
      </div>
      {note.blocks.slice(0, 4).map((block, index) => (
        <p className="flex min-w-0 items-start gap-2" key={index}>
          {block.type === 'check' && <input type="checkbox" checked={!!block.checked} disabled aria-label={block.checked ? 'Completed' : 'Incomplete'} />}
          <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><NoteText block={block} /></span>
        </p>
      ))}
      {note.tags.length > 0 && <ul aria-label={tr("Tags")} className="flex flex-wrap gap-2 text-sm">
        {note.tags.map(tag => <li className="max-w-full break-words rounded-full border px-2 py-1" key={tag}>{tag}</li>)}
      </ul>}
    </li>
  );
}

type EditorTarget = { id: string; revision: number; note?: Note };
type EditBlock = NoteBlock & { key: string };

function NoteEditor({ target, onClose, onSave, onDelete }: {
  target: EditorTarget;
  onClose: () => void;
  onSave: (input: NoteInput) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}) {
  const tr=useWorkspaceText();
  const [title, setTitle] = useState(target.note?.title ?? '');
  const [tags, setTags] = useState(target.note?.tags.join(', ') ?? '');
  const [pinned, setPinned] = useState(target.note?.pinned ?? false);
  const [blocks, setBlocks] = useState<EditBlock[]>(() => (target.note?.blocks.length ? target.note.blocks : [emptyBlock()])
    .map(block => ({ ...block, key: crypto.randomUUID() })));
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inputError, setInputError] = useState('');

  function changeBlock(key: string, change: Partial<NoteBlock>) {
    setBlocks(current => current.map(block => block.key === key ? { ...block, ...change } : block));
  }

  function append(type: NoteBlock['type']) {
    setBlocks(current => [...current, { text: '', type, key: crypto.randomUUID() }]);
  }

  async function perform(work: () => Promise<boolean>) {
    setSaving(true);
    setInputError('');
    try {
      if (await work()) onClose();
      else setInputError('Could not save this change on your device.');
    } finally {
      setSaving(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setInputError('Enter a note title.');
      return;
    }
    const cleanTags = [...new Set(tags.split(',').map(tag => tag.normalize('NFC').trim()).filter(Boolean))];
    if (cleanTags.length > 20 || cleanTags.some(tag => tag.length > 40)) {
      setInputError('Use up to 20 tags with a maximum of 40 characters each.');
      return;
    }
    const next = blocks.map(({ text, type, checked, bold, italic }): NoteBlock => ({
      text, type, bold: !!bold, italic: !!italic, ...(type === 'check' ? { checked: !!checked } : {}),
    }));
    void perform(() => onSave({ title: cleanTitle, blocks: next, tags: cleanTags, pinned }));
  }

  return (
    <DriveDialog title={target.note ? 'Edit note' : 'New note'} onClose={onClose} busy={saving}>
      {inputError && <p role="alert" className="mb-3">{inputError}</p>}
      {deleting ? (
        <div className="grid gap-3">
          <p>Delete “{target.note?.title}”?</p>
          <div className="flex gap-3">
            <button className="primary" disabled={saving} onClick={() => void perform(onDelete)}>{tr("Confirm delete")}</button>
            <button disabled={saving} onClick={() => setDeleting(false)}>{tr("Cancel")}</button>
          </div>
        </div>
      ) : (
        <form className="grid gap-4" onSubmit={save}>
          <label className="grid gap-1">{tr("Note title")}
            <input value={title} onChange={event => setTitle(event.target.value)} maxLength={200} required />
          </label>
          {blocks.map((block, index) => (
            <fieldset key={block.key} aria-label={'Block ' + (index + 1)} className="panel grid gap-2 rounded-lg p-3">
              <label className="grid gap-1">
                {'Block ' + (index + 1) + ' text'}
                <textarea aria-label={'Block ' + (index + 1) + ' text'} className="rounded-lg border p-2" value={block.text} rows={2} maxLength={4000}
                  onChange={event => changeBlock(block.key, { text: event.target.value })} />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={block.bold ? 'primary' : undefined} aria-pressed={!!block.bold} onClick={() => changeBlock(block.key, { bold: !block.bold })}>{tr("Bold")}</button>
                <button type="button" className={block.italic ? 'primary' : undefined} aria-pressed={!!block.italic} onClick={() => changeBlock(block.key, { italic: !block.italic })}>{tr("Italic")}</button>
                <button type="button" className={block.type === 'check' ? 'primary' : undefined} aria-pressed={block.type === 'check'}
                  onClick={() => changeBlock(block.key, { type: block.type === 'check' ? 'paragraph' : 'check', checked: false })}>{tr("Checklist item")}</button>
                {block.type === 'check' && <label className="flex items-center gap-2">
                  <input type="checkbox" checked={!!block.checked} onChange={event => changeBlock(block.key, { checked: event.target.checked })} />{tr("Completed")}
                </label>}
                {blocks.length > 1 && <button type="button" onClick={() => setBlocks(current => current.filter(candidate => candidate.key !== block.key))}>{tr("Remove block")}</button>}
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={blocks.length >= 100} onClick={() => append('paragraph')}>{tr("Add paragraph")}</button>
            <button type="button" disabled={blocks.length >= 100} onClick={() => append('check')}>{tr("Add checklist item")}</button>
          </div>
          <label className="grid gap-1">{tr("Tags")}
            <input value={tags} onChange={event => setTags(event.target.value)} placeholder={tr("Separate tags with commas")} maxLength={820} />
          </label>
          <label className="flex gap-2"><input type="checkbox" checked={pinned} onChange={event => setPinned(event.target.checked)} />{tr("Pin note")}</label>
          <div className="flex flex-wrap gap-3">
            <button className="primary" disabled={saving}>{tr("Save note")}</button>
            {target.note && <button type="button" disabled={saving} onClick={() => setDeleting(true)}>{tr("Delete note")}</button>}
          </div>
        </form>
      )}
    </DriveDialog>
  );
}

function NoteConflict({ item, choose }: { item: PendingNote; choose: (keepLocal: boolean) => void }) {
  const tr=useWorkspaceText();
  const server = item.conflict;
  return (
    <li className="panel grid gap-2 rounded-lg p-3">
      <p className="font-medium">{item.rejected?'Note change rejected. Previous view restored; your draft is saved locally.':'Another device changed this note'}</p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>{tr("Your version")}</dt><dd className="break-all">{item.input?.title ?? 'Deleted'}</dd>
          {item.input?.blocks.map((block, index) => <dd key={index} className="max-h-32 overflow-auto whitespace-pre-wrap break-all text-sm"><NoteText block={block} /></dd>)}
        </div>
        <div><dt>{tr("Server version")}</dt><dd className="break-all">{item.rejected?'See confirmed notes below':server?.title ?? 'Deleted'}</dd>
          {server?.blocks.map((block, index) => <dd key={index} className="max-h-32 overflow-auto whitespace-pre-wrap break-all text-sm"><NoteText block={block} /></dd>)}
        </div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button className="primary" onClick={() => choose(true)}>{item.rejected?'Retry saved change':'Keep my version'}</button>
        <button onClick={() => choose(false)}>{item.rejected?'Discard saved change':'Use server version'}</button>
      </div>
    </li>
  );
}

export function Notes({ accountId,command }: { accountId: string; command?:{id:string;serial:number} }) {
  const tr=useWorkspaceText();
  const { workspace, busy, online, error, sync, persist, resolve,restoreDeleted } = useNotes(accountId);
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<EditorTarget>();
  const [undo,setUndo]=useState<{id:string;revision:number;previous?:Note;deleted:boolean}>();
  const [undoBusy,setUndoBusy]=useState(false);
  async function saveWithUndo(target:EditorTarget,input:NoteInput|null){
    const ok=await persist(target.id,input,target.revision);
    if(ok)setUndo({id:target.id,revision:target.revision+1,previous:target.note,deleted:input===null});
    return ok;
  }
  const undoPending=undo&&workspace?.pending.some(row=>row.id===undo.id);
  const undoSaved=undo&&workspace?.saved.find(row=>row.id===undo.id);
  const undoAvailable=!!undo&&!undoPending&&(undo.deleted?!undoSaved:undoSaved?.revision===undo.revision);
  async function undoChange(){
    if(!undo||!undoAvailable||busy||!online)return;
    setUndoBusy(true);
    try{
      const previous=undo.previous;
      const content=previous?{title:previous.title,blocks:previous.blocks,tags:previous.tags,pinned:previous.pinned}:null;
      const restored=undo.deleted&&content?await restoreDeleted(undo.id,content,undo.revision):await persist(undo.id,content,undo.revision);
      if(restored)setUndo(undefined);
    }finally{setUndoBusy(false);}
  }
  const notes = useMemo(() => {
    if (!workspace) return [];
    const needle = query.normalize('NFC').trim().toLocaleLowerCase();
    return visibleNotes(workspace).filter(note => !needle || [note.title, ...note.tags, ...note.blocks.map(block => block.text)]
      .some(text => text.normalize('NFC').toLocaleLowerCase().includes(needle)));
  }, [workspace, query]);
  const consumed=useRef(0);
  useEffect(()=>{
    if(!command||!workspace||consumed.current===command.serial)return;
    const found=visibleNotes(workspace).find(note=>note.id===command.id);
    if(command.id!=='new'&&!found)return;
    const frame=requestAnimationFrame(()=>{
      consumed.current=command.serial;
      if(command.id==='new')setEditor({id:crypto.randomUUID(),revision:0});
      else if(found)setEditor({id:found.id,revision:found.revision,note:found});
    });
    return ()=>cancelAnimationFrame(frame);
  },[command,workspace]);
  const conflicts = workspace?.pending.filter(note => note.conflict !== undefined||note.rejected) ?? [];
  const queued = workspace?.pending.some(syncable);

  return (
    <section className="panel rounded-2xl p-5 md:p-8" aria-labelledby="notes-heading">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="notes-heading" className="text-2xl font-semibold">{tr("Notes")}</h2>
        <button className="primary" disabled={!workspace} onClick={() => setEditor({ id: crypto.randomUUID(), revision: 0 })}>{tr("New note")}</button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input aria-label={tr("Search notes")} placeholder={tr("Search notes")} value={query} onChange={event => setQuery(event.target.value)} />
        <button onClick={() => void sync()} disabled={busy || !online}>{tr("Sync notes")}</button>
      </div>
      {error && <p role="alert" className="mb-3">{error}</p>}
      {undo&&<div role="status" className="mb-3">{undoPending||busy?'Waiting for confirmation before Undo.':undoAvailable?'Last note change confirmed.':'Undo is unavailable for this version.'} <button disabled={!undoAvailable||busy||undoBusy||!online} onClick={()=>void undoChange()}>{tr("Undo note change")}</button><button onClick={()=>setUndo(undefined)}>{tr("Dismiss")}</button></div>}
      {queued && <p role="status" className="mb-3">{busy ? 'Syncing notes…' : 'Saved on this device. Waiting to sync.'}</p>}
      {!queued && !online && <p role="status" className="mb-3">{tr("Offline. Changes are saved on this device.")}</p>}
      {conflicts.length > 0 && <ul aria-label={tr("Note conflicts")} className="mb-4 grid gap-2">
        {conflicts.map(item => <NoteConflict key={item.id} item={item} choose={keepLocal => void resolve(item, keepLocal)} />)}
      </ul>}
      {!workspace ? (!error && <Skeleton label="Loading notes"/>) : notes.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">{notes.map(note => <NoteCard key={note.id} note={note}
          open={() => setEditor({ id: note.id, revision: note.revision, note })} />)}</ul>
      ) : <p>{query.trim() ? 'No matching notes.' : 'No notes yet.'}</p>}
      {editor && <NoteEditor key={editor.id} target={editor} onClose={() => setEditor(undefined)}
        onSave={input => saveWithUndo(editor,input)}
        onDelete={() => saveWithUndo(editor,null)} />}
    </section>
  );
}
