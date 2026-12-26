'use client';
import {useState} from 'react';
import {Skeleton} from './workspace-loading';
export function Sheets({command}:{command?:{id:string;serial:number}}) {
  const [loaded,setLoaded]=useState(0);
  const serial=command?.serial??1;
  return <div>{loaded!==serial&&<Skeleton label="Loading Sheets"/>}<iframe key={serial} className="w-full border-0 rounded-xl" style={{height:'80dvh'}} title="Sheets" src={'/sheets.html'+(command?.id?'?workbook='+encodeURIComponent(command.id):'')} onLoad={()=>setLoaded(serial)}/></div>;
}
