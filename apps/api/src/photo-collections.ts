/** Classification uses owned filenames, folder names and indexed metadata only. */
interface CollectionRow {
  name: string;
  folders: string[];
  width: number | null;
  height: number | null;
  latitude: number | null;
  longitude: number | null;
  labels: string[];
  archived: boolean;
}

export function classifyCollection(row: CollectionRow) {
  const manual = [...row.labels];
  const labels = new Set(manual);
  const media = /\.(mp4|m4v|webm|mov|avi|mkv|3gp)$/i.test(row.name) ? 'video'
    : /\.(jpg|jpeg|png|webp|gif)$/i.test(row.name) ? 'photo' : 'document';
  const paths = row.folders.join('/');
  if (media === 'photo') {
    if (/selfie|front[_ -]?cam/i.test(row.name)) labels.add('selfies');
    if ((row.height !== null && row.width !== null && row.height > row.width) || /portrait/i.test(row.name)) labels.add('portraits');
    if (/^(scan|receipt|document|invoice)/i.test(row.name)) labels.add('documents');
    if (/^screen[ _-]?(shot|capture)|^screenshot/i.test(row.name) ||
      /(?:^|\/)screen[ _-]?(shots|captures)(?:\/|$)/i.test(paths)) labels.add('screenshots');
    if (/(?:^|\/)whatsapp(?:[ _-]images)?(?:\/|$)/i.test(paths) ||
      /^(?:IMG|WA)[-_]?\d{8}[-_]WA\d+\./i.test(row.name)) labels.add('whatsapp');
    if (row.latitude !== null && row.longitude !== null && Number.isFinite(row.latitude) &&
        Number.isFinite(row.longitude) && Math.abs(row.latitude) <= 90 && Math.abs(row.longitude) <= 180) labels.add('places');
  }
  if (/(?:^|\/)downloads?(?:\/|$)/i.test(paths)) labels.add('downloads');
  if (row.archived) labels.add('archived');
  return {...row, media, manual, labels: [...labels]};
}
