'use client';
import React from 'react';
import {useWorkspaceText} from './workspace-language';

type Props = {
  reading: {status:string; temperatureC:number|null}|null;
  diskAlert: boolean;
  threshold: number;
};

export function DriveHealth({reading,diskAlert,threshold}:Props){
  const tr=useWorkspaceText();
  const status=reading?.status;
  const hot=reading?.temperatureC!=null && reading.temperatureC>=threshold;
  const failing=status==='failed'||status==='warning';
  const warning=failing||hot||diskAlert;
  return <div>
    {warning ? <p role="alert" className="rounded-lg border border-amber-500 p-3">
      {hot&&!failing
        ? tr("This drive is too hot. Copy your photos to another drive now.")
        : tr("This drive may be failing. Copy your photos to another drive now.")}
    </p> : status!=='passed' && <p role="status" className="rounded-lg border p-3">
      {tr("We couldn't check this drive. Ask the person who set up BharatBox to check it.")}
    </p>}
    {reading && <details>
      <summary>{tr("Drive details")}</summary>
      <p>SMART · {status}{reading.temperatureC!=null && ' · '+reading.temperatureC+'°C'}</p>
    </details>}
  </div>;
}
