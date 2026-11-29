import { clampByte, loadImageToCanvas } from './canvasUtils';

/**
 * Blend `overlay` over `base` by opacity (0–1). Same dimensions assumed after draw.
 * Returns PNG data URL.
 */
export async function blendImageSources(
  baseSrc: string,
  overlaySrc: string,
  opacity: number
): Promise<string> {
  const mix = Math.max(0, Math.min(1, opacity));
  if (mix >= 0.999) return overlaySrc;
  if (mix <= 0.001) return baseSrc;

  const base = await loadImageToCanvas(baseSrc, 'blend base');
  const over = await loadImageToCanvas(overlaySrc, 'blend overlay');
  if (!base || !over) return overlaySrc;

  const { canvas, ctx, width, height } = base;
  const oCtx = over.ctx;
  if (!ctx || !oCtx) return overlaySrc;

  // Draw overlay scaled into base size if needed
  if (over.width !== width || over.height !== height) {
    const tmp = document.createElement('canvas');
    tmp.width = width;
    tmp.height = height;
    const tctx = tmp.getContext('2d');
    if (!tctx) return overlaySrc;
    tctx.drawImage(over.canvas, 0, 0, width, height);
    const a = ctx.getImageData(0, 0, width, height);
    const b = tctx.getImageData(0, 0, width, height);
    mixPixels(a.data, b.data, mix);
    ctx.putImageData(a, 0, 0);
    return canvas.toDataURL('image/png');
  }

  const a = ctx.getImageData(0, 0, width, height);
  const b = oCtx.getImageData(0, 0, over.width, over.height);
  mixPixels(a.data, b.data, mix);
  ctx.putImageData(a, 0, 0);
  return canvas.toDataURL('image/png');
}

function mixPixels(base: Uint8ClampedArray, overlay: Uint8ClampedArray, mix: number): void {
  const n = Math.min(base.length, overlay.length);
  for (let i = 0; i < n; i += 4) {
    base[i] = clampByte(base[i] * (1 - mix) + overlay[i] * mix);
    base[i + 1] = clampByte(base[i + 1] * (1 - mix) + overlay[i + 1] * mix);
    base[i + 2] = clampByte(base[i + 2] * (1 - mix) + overlay[i + 2] * mix);
    base[i + 3] = clampByte(base[i + 3] * (1 - mix) + overlay[i + 3] * mix);
  }
}
