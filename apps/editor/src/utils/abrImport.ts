export interface AbrImportResult {
  /** Number of brush tips found (or estimated when the parser fails). */
  tips: number;
  /** First tip rendered as a white-on-alpha PNG, usable as BrushSettings.textureSrc. */
  textureSrc: string | null;
  /** True when ag-psd could not parse the file and the count is a size heuristic. */
  estimated: boolean;
}

function alphaToPng(alpha: Uint8Array, w: number, h: number): string | null {
  if (w < 1 || h < 1 || alpha.length < w * h) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = alpha[i];
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Parse a Photoshop .abr brush library (ag-psd), falling back to a file-size heuristic. */
export async function importAbrFile(file: File): Promise<AbrImportResult> {
  const buffer = await file.arrayBuffer();
  try {
    const { readAbr } = await import('ag-psd');
    const abr = readAbr(new Uint8Array(buffer));
    const first = abr.samples[0];
    return {
      tips: Math.max(abr.brushes.length, abr.samples.length),
      textureSrc: first ? alphaToPng(first.alpha, first.bounds.w, first.bounds.h) : null,
      estimated: false,
    };
  } catch {
    return {
      tips: Math.max(1, Math.round(file.size / 4096)),
      textureSrc: null,
      estimated: true,
    };
  }
}
