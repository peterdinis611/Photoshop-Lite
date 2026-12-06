import { brushFalloff, clampByte, loadImageToCanvas } from './canvasUtils';

export type SmudgeOptions = {
  /** Document-space brush radius */
  radius: number;
  /** How far pixels are pushed along the stroke (0–1). */
  strength?: number;
  /** Softness of brush edge (0–1). */
  hardness?: number;
  /**
   * Mixer mode: blend `mixColor` into smeared pixels (0 = pure smudge, 1 = paint mix).
   */
  mix?: number;
  mixColor?: { r: number; g: number; b: number };
};

function parseHex(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * Smudge / finger-paint: sample upstream along the stroke direction and push
 * pixels into the brush footprint. Optional mixer blend with a paint color.
 */
export async function applySmudgeStrokeToImage(
  src: string,
  layerX: number,
  layerY: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  options: SmudgeOptions
): Promise<string> {
  const loaded = await loadImageToCanvas(src, 'smudge');
  if (!loaded) return src;
  const { canvas, ctx, width, height } = loaded;

  const radius = Math.max(2, Math.round(options.radius));
  const strength = Math.max(0.05, Math.min(1, options.strength ?? 0.55));
  const hardness = Math.max(0, Math.min(1, options.hardness ?? 0.5));
  const mix = Math.max(0, Math.min(1, options.mix ?? 0));
  const mixRgb = options.mixColor ?? { r: 128, g: 128, b: 128 };

  const x0 = fromX - layerX;
  const y0 = fromY - layerY;
  const x1 = toX - layerX;
  const y1 = toY - layerY;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  // Sample from opposite direction of movement (pull pixels along)
  const pull = Math.max(1, radius * 0.45 * strength);
  const sx = x1 - ux * pull;
  const sy = y1 - uy * pull;

  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radius - 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radius - 1));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1) + radius + 1));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + radius + 1));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return src;

  const img = ctx.getImageData(minX, minY, bw, bh);
  const data = img.data;
  const srcCopy = new Uint8ClampedArray(data);

  const sample = (lx: number, ly: number) => {
    const ix = Math.max(0, Math.min(bw - 1, Math.round(lx - minX)));
    const iy = Math.max(0, Math.min(bh - 1, Math.round(ly - minY)));
    const i = (iy * bw + ix) * 4;
    return [srcCopy[i], srcCopy[i + 1], srcCopy[i + 2], srcCopy[i + 3]] as const;
  };

  for (let py = 0; py < bh; py++) {
    for (let px = 0; px < bw; px++) {
      const lx = minX + px;
      const ly = minY + py;
      const d = Math.hypot(lx - x1, ly - y1);
      if (d > radius) continue;
      const fall = brushFalloff(d, radius, hardness) * strength;
      if (fall < 0.01) continue;
      const [sr, sg, sb, sa] = sample(sx + (lx - x1), sy + (ly - y1));
      const i = (py * bw + px) * 4;
      let r = sr;
      let g = sg;
      let b = sb;
      if (mix > 0.001) {
        r = Math.round(r * (1 - mix) + mixRgb.r * mix);
        g = Math.round(g * (1 - mix) + mixRgb.g * mix);
        b = Math.round(b * (1 - mix) + mixRgb.b * mix);
      }
      data[i] = clampByte(data[i] * (1 - fall) + r * fall);
      data[i + 1] = clampByte(data[i + 1] * (1 - fall) + g * fall);
      data[i + 2] = clampByte(data[i + 2] * (1 - fall) + b * fall);
      data[i + 3] = clampByte(data[i + 3] * (1 - fall) + sa * fall);
    }
  }

  ctx.putImageData(img, minX, minY);
  return canvas.toDataURL('image/png');
}

export function mixColorFromHex(hex: string): { r: number; g: number; b: number } {
  return parseHex(hex);
}
