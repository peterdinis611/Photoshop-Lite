import { clampByte, createCanvas, gaussianBlurRgba, loadImageToCanvas } from './canvasUtils';

export type FrequencySeparationResult = {
  /** Low-frequency (blurred tone / color) PNG */
  lowSrc: string;
  /** High-frequency (texture detail, mid-grey base) PNG */
  highSrc: string;
  radius: number;
};

/**
 * One-click frequency separation: low = Gaussian blur, high = (original − low) + 128
 * so texture sits on mid-grey for Soft Light / Linear Light stacking.
 */
export async function frequencySeparate(
  src: string,
  radius = 8
): Promise<FrequencySeparationResult> {
  const loaded = await loadImageToCanvas(src, 'frequency separation');
  if (!loaded) throw new Error('Could not load image for frequency separation');
  const { canvas, ctx, width, height } = loaded;
  const original = ctx.getImageData(0, 0, width, height);
  const low = ctx.getImageData(0, 0, width, height);
  const r = Math.max(1, Math.min(40, Math.round(radius)));
  gaussianBlurRgba(low.data, width, height, r);

  const highCanvas = createCanvas(width, height);
  const highCtx = highCanvas.ctx;
  if (!highCtx) throw new Error('Canvas unavailable');
  const high = highCtx.createImageData(width, height);

  for (let i = 0; i < original.data.length; i += 4) {
    high.data[i] = clampByte(original.data[i] - low.data[i] + 128);
    high.data[i + 1] = clampByte(original.data[i + 1] - low.data[i + 1] + 128);
    high.data[i + 2] = clampByte(original.data[i + 2] - low.data[i + 2] + 128);
    high.data[i + 3] = original.data[i + 3];
  }
  highCtx.putImageData(high, 0, 0);

  const lowCanvas = createCanvas(width, height);
  if (!lowCanvas.ctx) throw new Error('Canvas unavailable');
  lowCanvas.ctx.putImageData(low, 0, 0);

  return {
    lowSrc: lowCanvas.canvas.toDataURL('image/png'),
    highSrc: highCanvas.canvas.toDataURL('image/png'),
    radius: r,
  };
}
