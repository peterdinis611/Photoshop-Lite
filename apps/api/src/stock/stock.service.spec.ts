import { BadRequestException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StockService } from './stock.service';
import { CacheService } from '../cache/cache.service';
import { resetUpstreamGuards } from '../common/upstream-guard';

describe('StockService', () => {
  let service: StockService;
  let cache: CacheService;

  beforeEach(() => {
    cache = {
      wrap: (_key: string, fn: () => Promise<unknown>) => fn(),
    } as unknown as CacheService;
    service = new StockService(cache);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetUpstreamGuards();
  });

  it('allows catalog hosts for proxy', () => {
    expect(service.assertAllowedImageUrl('https://cdn.polyhaven.com/x.png').hostname).toBe(
      'cdn.polyhaven.com'
    );
    expect(service.assertAllowedImageUrl('https://picsum.photos/id/1/200').hostname).toBe(
      'picsum.photos'
    );
    expect(
      service.assertAllowedImageUrl('https://api.dicebear.com/9.x/shapes/svg?seed=a').hostname
    ).toBe('api.dicebear.com');
  });

  it('rejects non-allowlisted hosts (SSRF guard)', () => {
    expect(() => service.assertAllowedImageUrl('https://evil.example/x.png')).toThrow(
      BadRequestException
    );
    expect(() => service.assertAllowedImageUrl('file:///etc/passwd')).toThrow(BadRequestException);
    expect(() => service.assertAllowedImageUrl('not-a-url')).toThrow(BadRequestException);
  });

  function mockFetchBody(bytes: Uint8Array, contentType: string, status = 200) {
    let read = false;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: {
        get: (k: string) =>
          k.toLowerCase() === 'content-type'
            ? contentType
            : k.toLowerCase() === 'content-length'
              ? String(bytes.byteLength)
              : null,
      },
      body: {
        getReader: () => ({
          read: async () => {
            if (read) return { done: true, value: undefined };
            read = true;
            return { done: false, value: bytes };
          },
          cancel: async () => undefined,
        }),
      },
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  }

  it('fetchImageBinary returns buffer + content type', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockFetchBody(bytes, 'image/png')));

    const result = await service.fetchImageBinary('https://cdn.polyhaven.com/thumb.png');
    expect(result.contentType).toBe('image/png');
    expect(Buffer.from(result.buffer).equals(Buffer.from(bytes))).toBe(true);
  });

  it('fetchImage wraps binary as data URL', async () => {
    const bytes = new Uint8Array(Buffer.from('svg-bytes'));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockFetchBody(bytes, 'image/svg+xml'))
    );

    const result = await service.fetchImage('https://api.dicebear.com/9.x/shapes/svg?seed=x');
    expect(result.contentType).toBe('image/svg+xml');
    expect(result.dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(result.byteLength).toBe(bytes.byteLength);
  });

  it('rejects upstream non-image content', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockFetchBody(new Uint8Array(8), 'text/html'))
    );

    await expect(
      service.fetchImageBinary('https://picsum.photos/id/1/100')
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects upstream HTTP errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(mockFetchBody(new Uint8Array(), 'image/png', 404))
    );
    await expect(
      service.fetchImageBinary('https://cdn.polyhaven.com/missing.png')
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects http:// and private hosts', () => {
    expect(() => service.assertAllowedImageUrl('http://cdn.polyhaven.com/x.png')).toThrow(
      BadRequestException
    );
    expect(() => service.assertAllowedImageUrl('https://127.0.0.1/x.png')).toThrow(
      BadRequestException
    );
  });
});
