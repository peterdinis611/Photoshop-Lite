import { clampByte, loadImageToCanvas } from './canvasUtils';

/**
 * Exposure-fusion style HDR merge (Mertens-like weights: contrast × saturation × exposure).
 * Inputs should be aligned; no optical-flow alignment here.
 */
export async function mergeHdrExposure(
  sources: string[],
  options?: { contrastPower?: number }
): Promise<string> {
  if (sources.length === 0) throw new Error('Need at least one image');
  if (sources.length === 1) return sources[0];

  const loaded = await Promise.all(sources.map((s, i) => loadImageToCanvas(s, `hdr ${i}`)));
  const base = loaded[0];
  if (!base || loaded.some((l) => !l)) throw new Error('Failed to load HDR inputs');

  const { width, height, canvas, ctx } = base;
  const contrastPower = options?.contrastPower ?? 1;
  const frames = loaded.map((l) => {
    if (!l) throw new Error('missing');
    if (l.width !== width || l.height !== height) {
      const tmp = document.createElement('canvas');
      tmp.width = width;
      tmp.height = height;
      const t = tmp.getContext('2d');
      if (!t) throw new Error('canvas');
      t.drawImage(l.canvas, 0, 0, width, height);
      return t.getImageData(0, 0, width, height);
    }
    return l.ctx.getImageData(0, 0, width, height);
  });

  const out = ctx.createImageData(width, height);
  const n = frames.length;

  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    let wSum = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let f = 0; f < n; f++) {
      const d = frames[f].data;
      const rv = d[p];
      const gv = d[p + 1];
      const bv = d[p + 2];
      const av = d[p + 3];
      const L = (rv + gv + bv) / (3 * 255);
      const sat = (Math.max(rv, gv, bv) - Math.min(rv, gv, bv)) / 255;
      // Laplacian-ish contrast from local — use channel variance proxy
      const mean = (rv + gv + bv) / 3;
      const contrast =
        (Math.abs(rv - mean) + Math.abs(gv - mean) + Math.abs(bv - mean)) / (3 * 255);
      const exposure = Math.exp(-12 * (L - 0.5) * (L - 0.5));
      const w =
        Math.pow(Math.max(1e-4, contrast), contrastPower) *
        Math.max(1e-4, sat) *
        Math.max(1e-4, exposure);
      wSum += w;
      r += rv * w;
      g += gv * w;
      b += bv * w;
      a += av * w;
    }
    if (wSum < 1e-8) {
      out.data[p] = frames[0].data[p];
      out.data[p + 1] = frames[0].data[p + 1];
      out.data[p + 2] = frames[0].data[p + 2];
      out.data[p + 3] = frames[0].data[p + 3];
    } else {
      out.data[p] = clampByte(r / wSum);
      out.data[p + 1] = clampByte(g / wSum);
      out.data[p + 2] = clampByte(b / wSum);
      out.data[p + 3] = clampByte(a / wSum);
    }
  }

  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Focus stack: pick sharpest pixel per location using Laplacian variance in a small window.
 */
export async function mergeFocusStack(sources: string[]): Promise<string> {
  if (sources.length === 0) throw new Error('Need at least one image');
  if (sources.length === 1) return sources[0];

  const loaded = await Promise.all(sources.map((s, i) => loadImageToCanvas(s, `focus ${i}`)));
  const base = loaded[0];
  if (!base || loaded.some((l) => !l)) throw new Error('Failed to load focus inputs');
  const { width, height, canvas, ctx } = base;

  const frames = loaded.map((l) => {
    if (!l) throw new Error('missing');
    if (l.width !== width || l.height !== height) {
      const tmp = document.createElement('canvas');
      tmp.width = width;
      tmp.height = height;
      const t = tmp.getContext('2d');
      if (!t) throw new Error('canvas');
      t.drawImage(l.canvas, 0, 0, width, height);
      return t.getImageData(0, 0, width, height);
    }
    return l.ctx.getImageData(0, 0, width, height);
  });

  const sharpness = frames.map((frame) => laplacianEnergy(frame.data, width, height));
  const out = ctx.createImageData(width, height);

  for (let i = 0; i < width * height; i++) {
    let best = 0;
    let bestS = -1;
    for (let f = 0; f < frames.length; f++) {
      if (sharpness[f][i] > bestS) {
        bestS = sharpness[f][i];
        best = f;
      }
    }
    const p = i * 4;
    const d = frames[best].data;
    out.data[p] = d[p];
    out.data[p + 1] = d[p + 1];
    out.data[p + 2] = d[p + 2];
    out.data[p + 3] = d[p + 3];
  }

  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}

function laplacianEnergy(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const L = (xx: number, yy: number) => {
        const p = (yy * w + xx) * 4;
        return 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      };
      const lap = Math.abs(4 * L(x, y) - L(x - 1, y) - L(x + 1, y) - L(x, y - 1) - L(x, y + 1));
      out[i] = lap;
    }
  }
  return out;
}
