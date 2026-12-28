'use client';
import {useWorkspaceText} from './workspace-language';

import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';

export function ConnectPhone() {
  const tr=useWorkspaceText();
  const [origin, setOrigin] = useState('');
  return <details className="my-5 rounded-xl border p-4" onToggle={event => {
    if (event.currentTarget.open) setOrigin(window.location.origin);
  }}>
    <summary className="cursor-pointer font-semibold">{tr("Connect Android phone")}</summary>
    {/^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/.test(origin) && !['localhost', '127.0.0.1'].includes(new URL(origin).hostname)
      ? <div className="mt-4 flex flex-wrap items-center gap-5">
          <QRCodeSVG value={'bharatbox:v1:' + origin} size={210} level="M" marginSize={4} title={tr("BharatBox server address")} className="max-w-full h-auto" />
          <div className="max-w-sm">
            <p className="break-all font-semibold">{origin}</p>
            <p>{tr("In the Android app choose Scan server QR. Compare the address before signing in. This code only contains the server address.")}</p>
          </div>
          <details className="w-full">
            <summary className="cursor-pointer font-semibold">{tr("Invite family by QR")}</summary>
            <p className="my-3">{tr("Scan with a phone camera on your private network. Each person creates a separate account. This QR only opens signup and grants no file access.")}</p>
            <QRCodeSVG value={origin + '/#family'} size={210} level="M" marginSize={4} title={tr("Family signup")} className="max-w-full h-auto" />
          </details>
        </div>
      : <p className="my-3">{tr("Open BharatBox using the private HTTPS address reachable from your phone. Localhost only works on this computer.")}</p>}
    <a className="underline" href="https://itspsr.github.io/bharatbox/server.html" target="_blank" rel="noreferrer">{tr("Computer and phone setup guide")}</a>
  <p className="mt-3"><a className="underline" href="https://itspsr.github.io/bharatbox/test.html#report" rel="noreferrer" target="_blank">{tr("Give optional installation feedback")}</a></p>
  </details>;
}
