import { BadRequestException } from '@nestjs/common';
import { isIP } from 'node:net';
import { noteUpstreamResponse, type UpstreamName } from './upstream-guard';

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BYTES = 12 * 1024 * 1024;
const MAX_REDIRECTS = 5;

/** Hosts / suffixes that may be used for stock + catalog image proxy. */
export const IMAGE_PROXY_HOST_ALLOW = [
  'images.unsplash.com',
  'plus.unsplash.com',
  'images.pexels.com',
  'www.pexels.com',
  'api.openverse.org',
  'upload.wikimedia.org',
  'live.staticflickr.com',
  'c1.staticflickr.com',
  'c2.staticflickr.com',
  'i.imgur.com',
  'cdn.pixabay.com',
  'images.rawpixel.com',
  'openverse.org',
  'cdn.polyhaven.com',
  'dl.polyhaven.com',
  'api.polyhaven.com',
  'picsum.photos',
  'fastly.picsum.photos',
  'i.picsum.photos',
  'api.dicebear.com',
] as const;

const IMAGE_PROXY_SUFFIXES = [
  '.unsplash.com',
  '.pexels.com',
  '.staticflickr.com',
  '.wikimedia.org',
  '.openverse.org',
  '.polyhaven.com',
  '.picsum.photos',
  '.dicebear.com',
  '.flickr.com',
] as const;

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === '0.0.0.0') {
    return true;
  }
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') return true;

  const ipVersion = isIP(host);
  if (!ipVersion) {
    // Block obvious metadata / internal DNS names
    if (
      host.endsWith('.internal') ||
      host.endsWith('.local') ||
      host.endsWith('.lan') ||
      host === 'metadata.google.internal'
    ) {
      return true;
    }
    return false;
  }

  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    return false;
  }

  // IPv6 unique-local / link-local / loopback
  const normalized = host.toLowerCase();
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80')) return true;
  if (normalized === '::1') return true;
  return false;
}

export function assertHttpsUrl(rawUrl: string, label = 'URL'): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestException(`Invalid ${label}`);
  }
  if (parsed.protocol !== 'https:') {
    throw new BadRequestException(`Only https ${label} are allowed`);
  }
  if (parsed.username || parsed.password) {
    throw new BadRequestException(`Credentials in ${label} are not allowed`);
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new BadRequestException(`Private/local hosts are not allowed`);
  }
  return parsed;
}

export function isAllowedImageProxyHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (IMAGE_PROXY_HOST_ALLOW.some((h) => host === h)) return true;
  if (IMAGE_PROXY_SUFFIXES.some((s) => host.endsWith(s))) return true;
  // farmN.staticflickr.com
  if (/^farm\d+\.staticflickr\.com$/.test(host)) return true;
  return false;
}

export function assertAllowedImageProxyUrl(rawUrl: string): URL {
  const parsed = assertHttpsUrl(rawUrl, 'image URL');
  if (!isAllowedImageProxyHost(parsed.hostname)) {
    throw new BadRequestException(`Host not allowed for stock fetch: ${parsed.hostname}`);
  }
  return parsed;
}

async function readBodyWithCap(
  res: Response,
  maxBytes: number
): Promise<Buffer> {
  const lenHeader = res.headers.get('content-length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new BadRequestException('Image too large to proxy');
    }
  }

  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new BadRequestException('Image too large to proxy');
    }
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        throw new BadRequestException('Image too large to proxy');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

export type SafeFetchOptions = {
  maxBytes?: number;
  timeoutMs?: number;
  /** Validate every hop (including the first URL). */
  assertUrl: (url: string) => URL;
  accept?: string;
  errorAs?: 'http' | 'throw';
  /** When set, HTTP 429/503 opens the shared upstream circuit. */
  upstream?: UpstreamName;
};

function fail(message: string, mode: 'http' | 'throw'): never {
  if (mode === 'throw') throw new Error(message);
  throw new BadRequestException(message);
}

/**
 * HTTPS fetch with private-IP block (via assertUrl), manual redirect re-validation,
 * streaming byte cap, and AbortSignal timeout.
 */
export async function safeFetchBytes(
  rawUrl: string,
  options: SafeFetchOptions
): Promise<{ buffer: Buffer; contentType: string; finalUrl: string }> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const errMode = options.errorAs ?? 'http';

  let current = options.assertUrl(rawUrl).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res: Response;
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: options.accept || 'image/*,*/*;q=0.8',
          'User-Agent': 'PhotoshopLiteSafeFetch/1.0',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        fail('Upstream fetch timed out', errMode);
      }
      fail(
        `Upstream fetch failed: ${err instanceof Error ? err.message : String(err)}`,
        errMode
      );
    }
    clearTimeout(timer);

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) fail('Redirect without Location', errMode);
      const next = new URL(loc, current).toString();
      current = options.assertUrl(next).toString();
      continue;
    }

    if (!res.ok) {
      if (options.upstream) {
        noteUpstreamResponse(options.upstream, res);
      }
      fail(`Upstream HTTP ${res.status}`, errMode);
    }

    const contentType = (res.headers.get('content-type') || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();

    const buffer = await readBodyWithCap(res, maxBytes);
    return { buffer, contentType, finalUrl: current };
  }

  fail('Too many redirects', errMode);
}

/**
 * Fetch an image with allowlisted stock/catalog hosts.
 */
export async function safeFetchImageBinary(
  rawUrl: string,
  options: Omit<SafeFetchOptions, 'assertUrl'> & {
    assertUrl?: (url: string) => URL;
  } = {}
): Promise<{ buffer: Buffer; contentType: string; finalUrl: string }> {
  const result = await safeFetchBytes(rawUrl, {
    ...options,
    assertUrl: options.assertUrl ?? assertAllowedImageProxyUrl,
    errorAs: 'http',
    upstream: options.upstream ?? 'media',
  });
  if (!result.contentType.startsWith('image/')) {
    throw new BadRequestException(`Not an image (${result.contentType})`);
  }
  return result;
}

/** AI result download hosts (Replicate / HF / fal / …). */
export function assertAllowedAiDownloadUrl(outputUrl: string): URL {
  const parsed = assertHttpsUrl(outputUrl, 'result URL');
  const host = parsed.hostname.toLowerCase();
  const allowed =
    host === 'api.replicate.com' ||
    host === 'replicate.delivery' ||
    host.endsWith('.replicate.delivery') ||
    host === 'replicate.com' ||
    host.endsWith('.replicate.com') ||
    host.endsWith('.hf.co') ||
    host.endsWith('.huggingface.co') ||
    host.endsWith('.fal.media') ||
    host.endsWith('.fal.ai') ||
    host === 'fal.media' ||
    host.endsWith('.together.ai') ||
    host.endsWith('.fireworks.ai') ||
    host.endsWith('.deepai.org') ||
    host === 'api.deepai.org' ||
    host.endsWith('.clipdrop.co') ||
    host.endsWith('.photoroom.com');
  if (!allowed) {
    throw new Error(`Refusing to download from host: ${host}`);
  }
  return parsed;
}

export async function safeFetchAiBytes(
  outputUrl: string,
  maxBytes = 40 * 1024 * 1024
): Promise<{ buffer: Buffer; contentType: string }> {
  const { buffer, contentType } = await safeFetchBytes(outputUrl, {
    maxBytes,
    assertUrl: (u) => assertAllowedAiDownloadUrl(u),
    accept: 'image/*,application/json,text/plain,*/*;q=0.5',
    errorAs: 'throw',
  });
  return { buffer, contentType };
}
