// Read only the EXIF fields used in the private timeline. No recursive IFD traversal.
export function photoTags(exif?: Buffer) {
  const empty = { captured: null, camera: null, latitude: null, longitude: null };
  if (!exif || exif.length > 1024 * 1024) return empty;
  const b = exif.subarray(exif.toString('latin1', 0, 6) === 'Exif\0\0' ? 6 : 0);
  const order = b.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return empty;
  const short = (i: number) => order === 'II' ? b.readUInt16LE(i) : b.readUInt16BE(i);
  const long = (i: number) => order === 'II' ? b.readUInt32LE(i) : b.readUInt32BE(i);
  function directory(offset: number) {
    const fields = new Map<number, number>();
    if (offset >= 8) {
      const count = Math.min(short(offset), 512);
      for (let i = 0; i < count; i++) {
        const pos = offset + 2 + 12 * i;
        fields.set(short(pos), pos);
      }
    }
    return fields;
  }
  function child(pos?: number) {
    return directory(pos && short(pos + 2) === 4 && long(pos + 4) === 1 ? long(pos + 8) : 0);
  }
  function ascii(pos?: number) {
    if (!pos || short(pos + 2) !== 2) return '';
    const size = long(pos + 4);
    if (!size || size > 256) return '';
    const start = size <= 4 ? pos + 8 : long(pos + 8);
    return b.toString('latin1', start, start + size).replace(/[^ -~]/g, '').trim();
  }
  function degrees(pos?: number) {
    if (!pos || short(pos + 2) !== 5 || long(pos + 4) !== 3) return NaN;
    const start = long(pos + 8);
    const fraction = (i: number) => long(start + i) / long(start + i + 4);
    return fraction(0) + fraction(8) / 60 + fraction(16) / 3600;
  }
  try {
    if (short(2) !== 42) return empty;
    const root = directory(long(4));
    const camera = [ascii(root.get(271)), ascii(root.get(272))].join(' ').trim().slice(0, 120);
    const taken = ascii(child(root.get(34665)).get(36867));
    const iso = taken.replace(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)$/, '$1-$2-$3T$4Z');
    const date = new Date(iso);
    const captured = taken !== iso && Number.isFinite(date.getTime()) ? date : null;
    const gps = child(root.get(34853));
    const north = ascii(gps.get(1)), east = ascii(gps.get(3));
    const lat = degrees(gps.get(2)), lon = degrees(gps.get(4));
    const valid = /^[NS]$/.test(north) && /^[EW]$/.test(east) && lat <= 90 && lon <= 180;
    return { camera: camera || null, captured,
      latitude: valid ? lat * (north === 'S' ? -1 : 1) : null,
      longitude: valid ? lon * (east === 'W' ? -1 : 1) : null };
  } catch {
    // Out-of-range TIFF offsets must never invalidate the underlying image.
    return empty;
  }
}
