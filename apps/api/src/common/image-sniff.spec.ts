import { describe, expect, it } from 'vitest';
import { normalizeUploadMime, sniffImageMime } from './image-sniff';

describe('image-sniff', () => {
  it('detects PNG / JPEG / GIF / WEBP / BMP magic bytes', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(sniffImageMime(png)).toEqual({ mime: 'image/png', ext: 'png' });

    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffImageMime(jpeg)).toEqual({ mime: 'image/jpeg', ext: 'jpg' });

    const gif = Buffer.from('GIF89a......');
    expect(sniffImageMime(gif)).toEqual({ mime: 'image/gif', ext: 'gif' });

    const webp = Buffer.alloc(12);
    webp.write('RIFF', 0);
    webp.write('WEBP', 8);
    expect(sniffImageMime(webp)).toEqual({ mime: 'image/webp', ext: 'webp' });

    const bmp = Buffer.from([0x42, 0x4d, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffImageMime(bmp)).toEqual({ mime: 'image/bmp', ext: 'bmp' });
  });

  it('rejects non-images and prefers sniffed mime', () => {
    expect(sniffImageMime(Buffer.from('not-an-image!!'))).toBeNull();
    expect(normalizeUploadMime('image/jpeg', { mime: 'image/png', ext: 'png' })).toBe(
      'image/png'
    );
    expect(normalizeUploadMime('image/jpg', { mime: 'image/jpeg', ext: 'jpg' })).toBe(
      'image/jpeg'
    );
  });
});
