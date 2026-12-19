'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { request } from '../api';

function Preview({ token, id }: { token: string; id: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url = '';
    fetch('/api/public/albums?image=' + id, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }), signal: controller.signal, cache: 'no-store',
    }).then(async res => {
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [id,token]);
  return src ? <Image alt="Shared photo" unoptimized src={src} width={960} height={960} className="rounded-lg" />
    : <p>{failed ? 'Photo unavailable' : 'Loading photo…'}</p>;
}

export default function AlbumPage() {
  const [data, setData] = useState<{token:string;name:string;ids:string[];credit:boolean}>();
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(12);
  useEffect(() => {
    const token = location.hash.slice(1);
    request<{name:string;ids:string[]}>('public/albums','POST',{ token })
      .then(album => setData({ ...album, token, credit: location.search === '?credit=1' })).catch(() => setFailed(true));
  }, []);
  return <main className="mx-auto grid max-w-6xl gap-5 p-6">
    <h1 className="text-2xl font-bold">{data?.name ?? 'Shared album'}</h1>
    {!data ? <p>{failed ? 'Album unavailable.' : 'Loading album…'}</p> : <>
      {data.credit && <a className="underline" href="https://itspsr.github.io/bharatbox/" rel="noreferrer" target="_blank">Powered by BharatBox</a>}
      {!data.ids.length && <p>This album is empty.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.ids.slice(0,limit).map(id => <Preview key={id} id={id} token={data.token} />)}
      </div>
      {limit < data.ids.length && <button onClick={() => setLimit(limit + 12)}>More photos</button>}
    </>}
  </main>;
}
