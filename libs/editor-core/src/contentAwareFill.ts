import { clampByte, loadImageToCanvas } from './canvasUtils';
import type { SelectionShape } from '@photoshop-lite/shared-types';

/**
 * Local Content-Aware Fill: for each masked pixel, sample a ring outside the
 * selection and blend nearest annulus textures (spot-heal style, selection-wide).
 */
export async function contentAwareFillSelection(
  src: string,
  layerX: number,
  layerY: number,
  selection: SelectionShape,
  options?: { iterations?: number }
): Promise<string> {
  const loaded = await loadImageToCanvas(src, 'content-aware fill');
  if (!loaded) return src;
  const { canvas, ctx, width, height } = loaded;
  const iterations = Math.max(1, Math.min(4, options?.iterations ?? 2));

  const mask = buildLocalMask(selection, layerX, layerY, width, height);
  if (!mask) return src;

  let img = ctx.getImageData(0, 0, width, height);
  for (let pass = 0; pass < iterations; pass++) {
    img = healPass(img, mask, width, height);
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function buildLocalMask(
  selection: SelectionShape,
  layerX: number,
  layerY: number,
  width: number,
  height: number
): Uint8Array | null {
  const mask = new Uint8Array(width * height);
  let any = false;

  if (selection.path && selection.path.length >= 6) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext('2d');
    if (!c) return null;
    c.beginPath();
    c.moveTo(selection.path[0] - layerX, selection.path[1] - layerY);
    for (let i = 2; i < selection.path.length; i += 2) {
      c.lineTo(selection.path[i] - layerX, selection.path[i + 1] - layerY);
    }
    c.closePath();
    c.fillStyle = '#fff';
    c.fill();
    const data = c.getImageData(0, 0, width, height).data;
    for (let i = 0; i < mask.length; i++) {
      if (data[i * 4] > 128) {
        mask[i] = 255;
        any = true;
      }
    }
    return any ? mask : null;
  }

  const x0 = Math.max(0, Math.floor(selection.x - layerX));
  const y0 = Math.max(0, Math.floor(selection.y - layerY));
  const x1 = Math.min(width, Math.ceil(selection.x - layerX + selection.width));
  const y1 = Math.min(height, Math.ceil(selection.y - layerY + selection.height));
  const mode = selection.mode || 'rect';
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = Math.max(1, (x1 - x0) / 2);
  const ry = Math.max(1, (y1 - y0) / 2);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      let inside = true;
      if (mode === 'ellipse') {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        inside = nx * nx + ny * ny <= 1;
      }
      if (inside) {
        mask[y * width + x] = 255;
        any = true;
      }
    }
  }
  return any ? mask : null;
}

function healPass(
  img: ImageData,
  mask: Uint8Array,
  width: number,
  height: number
): ImageData {
  const src = new Uint8ClampedArray(img.data);
  const out = img.data;
  const ring = 6;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const mi = y * width + x;
      if (!mask[mi]) continue;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let n = 0;
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const d = Math.hypot(dx, dy);
          if (d < ring * 0.55 || d > ring) continue;
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
          if (mask[yy * width + xx]) continue;
          const i = (yy * width + xx) * 4;
          rSum += src[i];
          gSum += src[i + 1];
          bSum += src[i + 2];
          aSum += src[i + 3];
          n++;
        }
      }
      if (n === 0) {
        // Fall back to nearest non-mask pixel
        for (let rad = 1; rad < 48 && n === 0; rad++) {
          for (let dy = -rad; dy <= rad; dy++) {
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
              const xx = x + dx;
              const yy = y + dy;
              if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
              if (mask[yy * width + xx]) continue;
              const i = (yy * width + xx) * 4;
              rSum += src[i];
              gSum += src[i + 1];
              bSum += src[i + 2];
              aSum += src[i + 3];
              n++;
            }
          }
        }
      }
      if (n === 0) continue;
      const oi = mi * 4;
      out[oi] = clampByte(rSum / n);
      out[oi + 1] = clampByte(gSum / n);
      out[oi + 2] = clampByte(bSum / n);
      out[oi + 3] = clampByte(aSum / n);
    }
  }
  return img;
}
