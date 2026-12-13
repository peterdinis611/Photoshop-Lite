/** Magic-byte sniff + MIME allowlist for asset uploads. */

export const ALLOWED_UPLOAD_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-ms-bmp',
]);

export type SniffedImage = {
  mime: string;
  ext: string;
};

export function sniffImageMime(buf: Buffer): SniffedImage | null {
  if (buf.length < 12) return null;

  // PNG
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // GIF
  if (buf.toString('ascii', 0, 6) === 'GIF87a' || buf.toString('ascii', 0, 6) === 'GIF89a') {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return { mime: 'image/bmp', ext: 'bmp' };
  }

  // AVIF / HEIC brand in ftyp
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis') {
      return { mime: 'image/avif', ext: 'avif' };
    }
  }

  return null;
}

export function normalizeUploadMime(declared: string | undefined, sniffed: SniffedImage): string {
  const d = (declared || '').toLowerCase().split(';')[0].trim();
  if (d === 'image/jpg') return 'image/jpeg';
  // Prefer sniffed; if client declared an allowed mime matching family, keep sniffed
  if (ALLOWED_UPLOAD_MIMES.has(d) || d === 'image/jpg') {
    return sniffed.mime === 'image/jpeg' ? 'image/jpeg' : sniffed.mime;
  }
  return sniffed.mime;
}
