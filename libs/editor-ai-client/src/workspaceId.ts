export const WORKSPACE_STORAGE_KEY = 'px_workspace_id';
export const WORKSPACE_HEADER = 'X-Workspace-Id';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Create a stable per-browser workspace id (person A ≠ person B). */
export function createWorkspaceId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    webCrypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytesToHex(bytes);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  throw new Error('Secure random generator unavailable');
}

export function getOrCreateWorkspaceId(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined'
    ? localStorage
    : null
): string {
  if (!storage) return createWorkspaceId();
  try {
    const existing = storage.getItem(WORKSPACE_STORAGE_KEY)?.trim();
    if (existing && existing.length >= 8) return existing;
    const next = createWorkspaceId();
    storage.setItem(WORKSPACE_STORAGE_KEY, next);
    return next;
  } catch {
    return createWorkspaceId();
  }
}
