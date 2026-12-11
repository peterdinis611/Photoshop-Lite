import { clampByte, loadImageToCanvas } from './canvasUtils';

export type BlendIfRange = {
  /** This layer luminance: black-in, black-out, white-in, white-out (0–255) */
  thisLayer: [number, number, number, number];
  /** Underlying luminance (optional; ignored when no underSrc) */
  underlying?: [number, number, number, number];
};

/**
 * Apply Blend If–style luminance gating: soft-mask this layer's alpha by
 * this-layer / underlying luminance split ranges (Photoshop-like).
 */
export async function applyBlendIf(
  layerSrc: string,
  underSrc: string | null,
  range: BlendIfRange
): Promise<string> {
  const layer = await loadImageToCanvas(layerSrc, 'blend-if layer');
  if (!layer) return layerSrc;
  const { canvas, ctx, width, height } = layer;
  const layerData = ctx.getImageData(0, 0, width, height);

  let underData: ImageData | null = null;
  if (underSrc) {
    const under = await loadImageToCanvas(underSrc, 'blend-if under');
    if (under) {
      if (under.width !== width || under.height !== height) {
        const tmp = document.createElement('canvas');
        tmp.width = width;
        tmp.height = height;
        const t = tmp.getContext('2d');
        if (t) {
          t.drawImage(under.canvas, 0, 0, width, height);
          underData = t.getImageData(0, 0, width, height);
        }
      } else {
        underData = under.ctx.getImageData(0, 0, width, height);
      }
    }
  }

  const [tb0, tb1, tw0, tw1] = range.thisLayer;
  const [ub0, ub1, uw0, uw1] = range.underlying ?? [0, 0, 255, 255];

  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const L =
      0.299 * layerData.data[p] +
      0.587 * layerData.data[p + 1] +
      0.114 * layerData.data[p + 2];
    let m = softRange(L, tb0, tb1, tw0, tw1);
    if (underData) {
      const u =
        0.299 * underData.data[p] +
        0.587 * underData.data[p + 1] +
        0.114 * underData.data[p + 2];
      m *= softRange(u, ub0, ub1, uw0, uw1);
    }
    layerData.data[p + 3] = clampByte(layerData.data[p + 3] * m);
  }

  ctx.putImageData(layerData, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Soft trapezoid: 0 outside [b0,w1], ramp to 1 between b0→b1 and w0→w1. */
function softRange(v: number, b0: number, b1: number, w0: number, w1: number): number {
  if (v <= b0 || v >= w1) return 0;
  if (v >= b1 && v <= w0) return 1;
  if (v < b1) return b1 <= b0 ? 1 : (v - b0) / (b1 - b0);
  return w1 <= w0 ? 1 : (w1 - v) / (w1 - w0);
}

export const DEFAULT_BLEND_IF: BlendIfRange = {
  thisLayer: [0, 0, 255, 255],
  underlying: [0, 0, 255, 255],
};
