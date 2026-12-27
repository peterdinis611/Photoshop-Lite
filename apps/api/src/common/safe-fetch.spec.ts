import { BadRequestException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertAllowedImageProxyUrl,
  assertHttpsUrl,
  isPrivateOrLocalHostname,
  safeFetchImageBinary,
} from './safe-fetch';
import { resetUpstreamGuards } from './upstream-guard';

function mockResponse(init: {
  status?: number;
  ok?: boolean;
  headers?: Record<string, string>;
  body?: Uint8Array | null;
  location?: string;
}) {
  const status = init.status ?? 200;
  const headers = new Map<string, string>();
  for (const [k, v] of Object.entries(init.headers || {})) headers.set(k.toLowerCase(), v);
  if (init.location) headers.set('location', init.location);

  const chunks = init.body ? [init.body] : [];
  let i = 0;
  return {
    ok: init.ok ?? (status >= 200 && status < 300),
    status,
    headers: {
      get: (k: string) => headers.get(k.toLowerCase()) ?? null,
    },
    body: {
      getReader: () => ({
        read: async () => {
          if (i >= chunks.length) return { done: true, value: undefined };
          const value = chunks[i++];
          return { done: false, value };
        },
        cancel: async () => undefined,
      }),
    },
    arrayBuffer: async () => {
      const b = init.body || new Uint8Array();
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    },
  };
}

describe('safe-fetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetUpstreamGuards();
  });

  it('blocks private / localhost hosts', () => {
    expect(isPrivateOrLocalHostname('127.0.0.1')).toBe(true);
    expect(isPrivateOrLocalHostname('10.0.0.1')).toBe(true);
    expect(isPrivateOrLocalHostname('192.168.1.1')).toBe(true);
    expect(isPrivateOrLocalHostname('169.254.169.254')).toBe(true);
    expect(isPrivateOrLocalHostname('localhost')).toBe(true);
    expect(isPrivateOrLocalHostname('cdn.polyhaven.com')).toBe(false);
    expect(() => assertHttpsUrl('http://cdn.polyhaven.com/x.png')).toThrow(BadRequestException);
    expect(() => assertHttpsUrl('https://127.0.0.1/x')).toThrow(BadRequestException);
  });

  it('allowlists stock hosts and rejects others', () => {
    expect(assertAllowedImageProxyUrl('https://cdn.polyhaven.com/a.png').hostname).toBe(
      'cdn.polyhaven.com'
    );
    expect(() => assertAllowedImageProxyUrl('https://evil.example/a.png')).toThrow(
      BadRequestException
    );
  });

  it('re-validates redirect hops and refuses private redirect targets', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({ status: 302, ok: false, location: 'https://127.0.0.1/secret.png' })
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      safeFetchImageBinary('https://picsum.photos/id/1/100')
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://picsum.photos/id/1/100',
      expect.objectContaining({ redirect: 'manual' })
    );
  });

  it('follows allowlisted redirects and caps bytes while streaming', async () => {
    const png = new Uint8Array([137, 80, 78, 71, 0, 0, 0, 0]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({
          status: 302,
          ok: false,
          location: 'https://cdn.polyhaven.com/final.png',
        })
      )
      .mockResolvedValueOnce(
        mockResponse({
          status: 200,
          headers: { 'content-type': 'image/png' },
          body: png,
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await safeFetchImageBinary('https://picsum.photos/id/1/100');
    expect(result.contentType).toBe('image/png');
    expect(result.buffer.byteLength).toBe(png.byteLength);
    expect(result.finalUrl).toBe('https://cdn.polyhaven.com/final.png');
  });

  it('rejects oversize bodies mid-stream', async () => {
    const big = new Uint8Array(64);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        mockResponse({
          status: 200,
          headers: { 'content-type': 'image/png' },
          body: big,
        })
      )
    );
    await expect(
      safeFetchImageBinary('https://cdn.polyhaven.com/x.png', { maxBytes: 16 })
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
