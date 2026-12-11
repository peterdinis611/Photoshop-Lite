import { loadImageToCanvas } from './canvasUtils';

export type HistogramChannels = {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  lum: Uint32Array;
  pixels: number;
  /** Fraction of pixels near pure black (0–1) */
  shadowClip: number;
  /** Fraction of pixels near pure white (0–1) */
  highlightClip: number;
};

/**
 * RGB + luminance histogram with clipping ratios.
 * Optionally restrict to a document-space selection rect in layer-local coords.
 */
export async function computeHistogram(
  src: string,
  options?: {
    /** Layer-local crop rect */
    region?: { x: number; y: number; width: number; height: number };
    /** Soft mask data URL (doc or layer space) — white = include */
    softMaskSrc?: string;
    sampleStep?: number;
  }
): Promise<HistogramChannels> {
  const loaded = await loadImageToCanvas(src, 'histogram');
  if (!loaded) {
    return emptyHist();
  }
  const { ctx, width, height } = loaded;
  const step = Math.max(1, options?.sampleStep ?? (width * height > 1_000_000 ? 2 : 1));

  let sx = 0;
  let sy = 0;
  let sw = width;
  let sh = height;
  if (options?.region) {
    sx = Math.max(0, Math.floor(options.region.x));
    sy = Math.max(0, Math.floor(options.region.y));
    sw = Math.min(width - sx, Math.ceil(options.region.width));
    sh = Math.min(height - sy, Math.ceil(options.region.height));
  }
  if (sw < 1 || sh < 1) return emptyHist();

  const img = ctx.getImageData(sx, sy, sw, sh);
  const data = img.data;

  let mask: Uint8ClampedArray | null = null;
  if (options?.softMaskSrc) {
    const m = await loadImageToCanvas(options.softMaskSrc, 'hist mask');
    if (m) {
      const scaled = document.createElement('canvas');
      scaled.width = sw;
      scaled.height = sh;
      const sctx = scaled.getContext('2d');
      if (sctx) {
        sctx.drawImage(m.canvas, 0, 0, sw, sh);
        mask = sctx.getImageData(0, 0, sw, sh).data;
      }
    }
  }

  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const lum = new Uint32Array(256);
  let pixels = 0;
  let shadow = 0;
  let highlight = 0;

  for (let y = 0; y < sh; y += step) {
    for (let x = 0; x < sw; x += step) {
      const i = (y * sw + x) * 4;
      if (mask && mask[i] < 128) continue;
      const rv = data[i];
      const gv = data[i + 1];
      const bv = data[i + 2];
      const a = data[i + 3];
      if (a < 8) continue;
      r[rv]++;
      g[gv]++;
      b[bv]++;
      const L = Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv);
      lum[L]++;
      pixels++;
      if (L <= 5) shadow++;
      if (L >= 250) highlight++;
    }
  }

  return {
    r,
    g,
    b,
    lum,
    pixels,
    shadowClip: pixels ? shadow / pixels : 0,
    highlightClip: pixels ? highlight / pixels : 0,
  };
}

function emptyHist(): HistogramChannels {
  return {
    r: new Uint32Array(256),
    g: new Uint32Array(256),
    b: new Uint32Array(256),
    lum: new Uint32Array(256),
    pixels: 0,
    shadowClip: 0,
    highlightClip: 0,
  };
}
