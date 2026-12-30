'use client';

import {useEffect,useId,useRef,useState} from 'react';
import {request} from './api';
import {copy,type Language} from './polish-copy';
import type {Item} from './drive-model';

export type Command = {id:'upload'|'folder'|'note'|'sheet'|'settings'|'theme'|'language';label:string};
type Match = {kind:'file';item:Item}|{kind:'note'|'sheet';id:string;title:string};
type Entry = {label:string;detail:string;run:()=>void};
export function CommandPalette({lang,close,choose,open,helpOnly=false}:{lang:Language;close:()=>void;choose:(id:Command['id'])=>void;open:(match:Match)=>void;helpOnly?:boolean}){
  const text=copy[lang];
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const heading=useId();
  const listId=useId();
  const toggle=useRef<HTMLButtonElement>(null);
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<Match[]>([]);
  const [index,setIndex]=useState(0);
  const [status,setStatus]=useState('');
  const [help,setHelp]=useState(helpOnly);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const node=dialog.current;
    node?.showModal();
    return ()=>{node?.close();if(previous?.isConnected)previous.focus();};
  },[]);
  useEffect(()=>{if(help)toggle.current?.focus();else input.current?.focus();},[help]);
  useEffect(()=>{
    const term=query.trim();
    if(!term||help)return;
    let current=true;
    const timer=setTimeout(()=>{
      setStatus(text.loading);
      request<Match[]>('workspace/search?q='+encodeURIComponent(term)).then(matches=>{
        if(current){setResults(matches);setStatus('');}
      }).catch(()=>{if(current){setResults([]);setStatus(text.failed);}});
    },180);
    return ()=>{current=false;clearTimeout(timer);};
  },[query,help,text.loading,text.failed]);
  const commands:Command[]=([ 'upload','folder','note','sheet','settings','theme','language'] as const).map(id=>({id,label:text[id]}));
  const term=query.trim().toLocaleLowerCase();
  const entries:Entry[]=[
    ...commands.filter(c=>!term||c.label.toLocaleLowerCase().includes(term)||c.id.includes(term)).map(c=>({label:c.label,detail:'→',run:()=>choose(c.id)})),
    ...(term?results:[]).map(m=>({label:m.kind==='file'?m.item.name:m.title,detail:m.kind==='file'?'Drive':m.kind==='note'?'Notes':'Sheets',run:()=>open(m)}))
  ];
  function run(entry?:Entry){if(entry){close();entry.run();}}
  const active=Math.min(index,Math.max(0,entries.length-1));
  useEffect(()=>{
    if(!help)document.getElementById(listId+'-'+active)?.scrollIntoView({block:'nearest'});
  },[active,help,listId,entries.length]);
  return <dialog ref={dialog} aria-labelledby={heading} className="bb-command panel rounded-2xl p-5" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
    <header className="flex items-center justify-between gap-3"><h2 id={heading} className="text-xl font-semibold">{help?text.help:text.palette}</h2><button ref={toggle} onClick={()=>setHelp(!help)} aria-label={text.help} aria-pressed={help}>?</button><button onClick={close}>{text.close}</button></header>
    {help?<dl className="grid grid-cols-2 gap-3 p-3"><dt>Ctrl / Cmd + K</dt><dd>{text.palette}</dd><dt>?</dt><dd>{text.help}</dd><dt>↑ / ↓</dt><dd>{text.navigate}</dd><dt>Enter</dt><dd>{text.open}</dd><dt>Esc</dt><dd>{text.close}</dd><dt>/</dt><dd>{text.searchDrive}</dd><dt>F2</dt><dd>{text.renameSelection}</dd></dl>:<>
      <input ref={input} className="w-full my-3" role="combobox" aria-autocomplete="list" aria-expanded={true} aria-controls={listId} aria-activedescendant={entries.length?listId+'-'+active:undefined} aria-label={text.search} placeholder={text.search} value={query} maxLength={200}
        onChange={e=>{setQuery(e.target.value);setIndex(0);setResults([]);setStatus('');}}
        onKeyDown={e=>{
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex((active+(e.key==='ArrowDown'?1:-1)+entries.length)%Math.max(entries.length,1));}
          if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();run(entries[active]);}
        }}/>
      <ul id={listId} role="listbox" aria-label={text.search} className="bb-command-results">{entries.map((entry,i)=><li key={i} role="presentation"><button type="button" role="option" id={listId+'-'+i} tabIndex={-1} className="w-full flex justify-between gap-2 text-left" aria-selected={i===active} onPointerMove={()=>setIndex(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>run(entry)}><span>{entry.label}</span><small>{entry.detail}</small></button></li>)}</ul>
      {status&&<p role="status">{status}</p>}{!entries.length&&!status&&<p>{text.empty}</p>}
    </>}
  </dialog>;
}
