'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { DriveDialog } from './drive-dialog';
import { driveFilePath, type Item } from './drive-model';

const supportedImages = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
type Preview = { kind: 'text'; text: string } | { kind: 'image'; source: string } | { kind: 'notice'; message: string };

export function FilePreview({ endpoint, name }: { endpoint: string; name: string }) {
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    const controller = new AbortController();
    let allocatedUrl: string | undefined;
    async function load() {
      const response = await fetch('/api/' + endpoint, { cache: 'no-store', signal: controller.signal });
      if (response.status === 415) {
        setPreview({ kind: 'notice', message: 'Preview unavailable for this file. Download it to open it.' });
        return;
      }
      if (!response.ok) throw new Error('Could not load the preview.');
      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() ?? '';
      if (type === 'application/json') {
        const data = await response.json();
        if (typeof data?.text !== 'string') throw new Error('Could not load the preview.');
        if (!controller.signal.aborted) setPreview({ kind: 'text', text: data.text });
      } else if (supportedImages.has(type)) {
        const image = await response.blob();
        if (controller.signal.aborted) return;
        allocatedUrl = URL.createObjectURL(image);
        setPreview({ kind: 'image', source: allocatedUrl });
      } else {
        throw new Error('Could not load the preview.');
      }
    }
    void load().catch(failure => {
      if (!controller.signal.aborted) setPreview({ kind: 'notice', message: failure.message });
    });
    return () => {
      controller.abort();
      if (allocatedUrl) URL.revokeObjectURL(allocatedUrl);
    };
  }, [endpoint]);

  if (!preview) return <p role="status">Loading preview…</p>;
  if (preview.kind === 'notice') return <p role="status">{preview.message}</p>;
  if (preview.kind === 'text') return <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg border p-3 text-sm">{preview.text}</pre>;
  return <Image unoptimized src={preview.source} alt={'Preview of ' + name} width={800} height={600}
    className="mx-auto h-auto max-h-96 max-w-full object-contain" />;
}

export function isPicture(item: Item) {
  return item.kind === 'file' && /\.(jpe?g|png|webp|gif)$/i.test(item.name) && Number(item.bytes) <= 33554432;
}

export function Thumbnail({ src }: { src: string }) {
  const [failed,setFailed] = useState(false);
  return failed ? <span className="block p-3 text-xs">Preview unavailable</span> :
    <Image unoptimized src={src} alt="" width={480} height={360} loading="lazy" onError={()=>setFailed(true)} />;
}

export function PreviewDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const endpoint = driveFilePath(item);
  return (
    <DriveDialog title={'Preview ' + item.name} onClose={onClose}>
      <FilePreview endpoint={isPicture(item) ? 'photos/'+item.id+'/image' : endpoint + '/preview'} name={item.name} />
      <a className="mt-4 inline-block underline" download href={'/api/' + endpoint}>Download</a>
    </DriveDialog>
  );
}
