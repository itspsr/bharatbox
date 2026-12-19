export type PendingUpload = {
  id: string;
  name: string;
  parent_id: string | null;
  bytes: string;
  partBytes: number;
  parts: { number: number; sha256: string }[];
};

export async function transmit(file: File, upload: PendingUpload, onProgress: (progress: number) => void, paused = () => false) {
  if (file.name.normalize('NFC').trim() !== upload.name || file.size !== Number(upload.bytes)) {
    throw new Error('Select the original file to resume this upload.');
  }
  const sent = new Map(upload.parts.map(part => [part.number, part.sha256]));
  for (const [number, expected] of sent) {
    if (paused()) throw new Error("Paused");
    const start = (number - 1) * upload.partBytes;
    const chunk = await file.slice(start, start + upload.partBytes).arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', chunk));
    const actual = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== expected) throw new Error('The selected file differs from the saved upload.');
  }
  for (let start = 0; start < file.size; start += upload.partBytes) {
    if (paused()) throw new Error("Paused");
    const number = start / upload.partBytes + 1;
    if (!sent.has(number)) {
      const response = await fetch('/api/drive/uploads/' + upload.id + '/parts/' + number, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file.slice(start, start + upload.partBytes),
      });
      if (!response.ok) throw new Error('Upload paused. Select the same file to resume.');
    }
    onProgress(Math.min(100, Math.floor((start + upload.partBytes) / file.size * 100)));
  }
}
