/** Pixel-align helpers for Transformer commits. */

/** Snap a scale factor so `base * |scale|` lands on a whole pixel (sign preserved). */
export function snapScaleToPixel(base: number, scale: number): number {
  if (!base || !Number.isFinite(scale) || scale === 0) return scale;
  const visual = base * Math.abs(scale);
  const rounded = Math.max(1, Math.round(visual));
  return (Math.sign(scale) * rounded) / base;
}

/** True when the rotated box is still axis-aligned (0 / 90 / 180 / 270°). */
export function isAxisAligned(rotation: number): boolean {
  const r = ((rotation % 90) + 90) % 90;
  return r < 0.01 || r > 89.99;
}

/**
 * Round position + size and snap scale so the on-canvas box has integer width/height.
 * Rotated layers keep their scale (only x / y are rounded).
 */
export function pixelAlignTransform(input: {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
}): { x: number; y: number; width: number; height: number; scaleX: number; scaleY: number } {
  const width = Math.max(1, Math.round(input.width));
  const height = Math.max(1, Math.round(input.height));
  const aligned = isAxisAligned(input.rotation);
  return {
    x: Math.round(input.x),
    y: Math.round(input.y),
    width,
    height,
    scaleX: aligned ? snapScaleToPixel(width, input.scaleX) : input.scaleX,
    scaleY: aligned ? snapScaleToPixel(height, input.scaleY) : input.scaleY,
  };
}
