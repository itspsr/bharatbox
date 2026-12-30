'use client';
import {useWorkspaceText} from './workspace-language';
import {useState,useContext,useEffect,useRef} from 'react';
import {WorkspaceLanguage} from './workspace-language';
import {Skeleton} from './workspace-loading';
export function Sheets({command}:{command?:{id:string;serial:number}}) {
  const tr=useWorkspaceText();
  const lang=useContext(WorkspaceLanguage);
  const frame=useRef<HTMLIFrameElement>(null);
  const [loaded,setLoaded]=useState(0);
  const serial=command?.serial??1;
  useEffect(()=>{frame.current?.contentWindow?.postMessage({type:'bharatbox-language',lang},location.origin);},[lang,loaded]);
  return <div>{loaded!==serial&&<Skeleton label={tr("Loading Sheets")}/>}<iframe ref={frame} key={serial} className="w-full border-0 rounded-xl" style={{height:'80dvh'}} title={tr("Sheets")} src={'/sheets.html'+(command?.id?'?workbook='+encodeURIComponent(command.id):'')} onLoad={()=>setLoaded(serial)}/></div>;
}
