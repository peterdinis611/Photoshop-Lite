import { zipSync } from 'fflate';
import { exportDocumentToDataUrl } from '@photoshop-lite/editor-konva';
import type { Artboard } from '../types/editor';
import { downloadBlob } from './exportExtended';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode flattened export'));
    img.src = src;
  });
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function safeFileStem(name: string): string {
  return (name || 'untitled').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'untitled';
}

/** Zip `{ path: dataUrl }` PNG entries. */
export function zipDataUrls(files: Record<string, string>): Blob {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, url] of Object.entries(files)) entries[name] = dataUrlToBytes(url);
  const zipped = zipSync(entries, { level: 0 }); // PNGs are already compressed
  return new Blob([zipped as BlobPart], { type: 'application/zip' });
}

async function cropFromFlat(
  flat: HTMLImageElement,
  flatScale: number,
  ab: Artboard,
  outScale: number
): Promise<string> {
  const w = Math.max(1, Math.round(ab.width * outScale));
  const h = Math.max(1, Math.round(ab.height * outScale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  if (ab.backgroundColor && ab.backgroundColor !== 'transparent') {
    ctx.fillStyle = ab.backgroundColor;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = 'high';
  // Source rect in the flattened export (document space × flatScale); canvas clips what lies outside.
  ctx.drawImage(
    flat,
    ab.x * flatScale,
    ab.y * flatScale,
    ab.width * flatScale,
    ab.height * flatScale,
    0,
    0,
    w,
    h
  );
  return canvas.toDataURL('image/png');
}

/**
 * Export each artboard at 1× and 2× as PNG, zipped.
 * Flattens the document once at 2×, then crops — artboard regions outside the document canvas
 * export as the artboard background only.
 */
export async function exportArtboardsZip(opts: {
  artboards: Artboard[];
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  scales?: number[];
}): Promise<Blob> {
  const { artboards, canvasWidth, canvasHeight, backgroundColor } = opts;
  if (artboards.length === 0) throw new Error('No artboards — add one from Layer → New Artboard');
  const scales = opts.scales?.length ? opts.scales : [1, 2];
  const flatScale = Math.max(...scales);
  const flatUrl = await exportDocumentToDataUrl({
    format: 'png',
    quality: 1,
    scale: flatScale,
    transparentBackground: true,
    backgroundColor: 'transparent',
    canvasWidth,
    canvasHeight,
  });
  void backgroundColor;
  const flat = await loadImage(flatUrl);

  const files: Record<string, string> = {};
  const used = new Set<string>();
  for (const ab of artboards) {
    let stem = safeFileStem(ab.name);
    while (used.has(stem)) stem += '-2';
    used.add(stem);
    for (const s of scales) {
      files[`${stem}${s === 1 ? '' : `@${s}x`}.png`] = await cropFromFlat(flat, flatScale, ab, s);
    }
  }
  return zipDataUrls(files);
}

export async function downloadArtboardsZip(
  opts: Parameters<typeof exportArtboardsZip>[0],
  fileName = 'artboards.zip'
): Promise<void> {
  downloadBlob(await exportArtboardsZip(opts), fileName);
}
