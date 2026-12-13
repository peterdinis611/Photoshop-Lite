import { isIP } from 'node:net';

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_BYTES = 40 * 1024 * 1024;
const MAX_REDIRECTS = 5;

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host === '0.0.0.0') return true;
  if (host === '::1') return true;
  const ver = isIP(host);
  if (!ver) {
    return host.endsWith('.internal') || host.endsWith('.local') || host.endsWith('.lan');
  }
  if (ver === 4) {
    const [a, b] = host.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  const n = host.toLowerCase();
  return n.startsWith('fc') || n.startsWith('fd') || n.startsWith('fe80');
}

export function assertAllowedAiDownloadUrl(outputUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(outputUrl);
  } catch {
    throw new Error('Invalid output URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only https result downloads are allowed');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in result URL are not allowed');
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error('Private/local hosts are not allowed');
  }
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

async function readCap(res: Response, maxBytes: number): Promise<Buffer> {
  const lenHeader = res.headers.get('content-length');
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error('Result payload too large');
    }
  }
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new Error('Result payload too large');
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
        throw new Error('Result payload too large');
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

/** Allowlisted AI CDN download with redirect re-check, timeout, and byte cap. */
export async function safeDownloadAiBytes(
  outputUrl: string,
  maxBytes = DEFAULT_MAX_BYTES
): Promise<{ buffer: Buffer; contentType: string }> {
  let current = assertAllowedAiDownloadUrl(outputUrl).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { Accept: 'image/*,application/json,text/plain,*/*;q=0.5' },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('Result download timed out');
      }
      throw err;
    }
    clearTimeout(timer);

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect without Location');
      current = assertAllowedAiDownloadUrl(new URL(loc, current).toString()).toString();
      continue;
    }
    if (!res.ok) throw new Error(`Failed to download result (${res.status})`);
    const contentType = (res.headers.get('content-type') || 'image/png')
      .split(';')[0]
      .trim();
    const buffer = await readCap(res, maxBytes);
    return { buffer, contentType };
  }
  throw new Error('Too many redirects');
}
