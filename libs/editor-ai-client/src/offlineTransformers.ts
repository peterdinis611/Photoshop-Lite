/**
 * On-device caption / segment via @huggingface/transformers (lazy-loaded).
 * First call downloads weights into the browser cache; later runs stay offline.
 */

export type OfflineCaptionResult = {
  text: string;
  model: string;
};

export type OfflineSegmentResult = {
  /** PNG data URL — white subject on black (layer-mask friendly). */
  maskDataUrl: string;
  label: string;
  model: string;
};

const CAPTION_MODEL = 'Xenova/vit-gpt2-image-captioning';
const SEGMENT_MODEL = 'Xenova/segformer-b0-finetuned-ade-512-512';

type CaptionPipeline = (input: string | Blob | HTMLCanvasElement, opts?: { max_new_tokens?: number }) => Promise<
  | { generated_text: string }
  | Array<{ generated_text: string }>
>;

type SegmentPipeline = (input: string | Blob | HTMLCanvasElement) => Promise<
  Array<{ label: string; score?: number; mask: { data: Float32Array | Uint8ClampedArray; width: number; height: number } }>
>;

let captionPipe: CaptionPipeline | null = null;
let segmentPipe: SegmentPipeline | null = null;

async function loadTransformers() {
  return import('@huggingface/transformers');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/png';
  const bin = atob(b64 || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function ensureCaptionPipeline(
  onProgress?: (pct: number, text: string) => void
): Promise<CaptionPipeline> {
  if (captionPipe) return captionPipe;
  onProgress?.(5, 'Loading caption model…');
  const { pipeline, env } = await loadTransformers();
  env.allowLocalModels = false;
  captionPipe = (await pipeline('image-to-text', CAPTION_MODEL, {
    progress_callback: (p: { progress?: number; status?: string }) => {
      if (typeof p.progress === 'number') {
        onProgress?.(Math.min(70, Math.round(p.progress * 0.7)), p.status || 'Downloading…');
      }
    },
  })) as CaptionPipeline;
  onProgress?.(75, 'Caption model ready');
  return captionPipe;
}

async function ensureSegmentPipeline(
  onProgress?: (pct: number, text: string) => void
): Promise<SegmentPipeline> {
  if (segmentPipe) return segmentPipe;
  onProgress?.(5, 'Loading segment model…');
  const { pipeline, env } = await loadTransformers();
  env.allowLocalModels = false;
  segmentPipe = (await pipeline('image-segmentation', SEGMENT_MODEL, {
    progress_callback: (p: { progress?: number; status?: string }) => {
      if (typeof p.progress === 'number') {
        onProgress?.(Math.min(70, Math.round(p.progress * 0.7)), p.status || 'Downloading…');
      }
    },
  })) as SegmentPipeline;
  onProgress?.(75, 'Segment model ready');
  return segmentPipe;
}

export async function offlineCaption(
  imageDataUrl: string,
  onProgress?: (pct: number, text: string) => void
): Promise<OfflineCaptionResult> {
  const pipe = await ensureCaptionPipeline(onProgress);
  onProgress?.(80, 'Captioning…');
  const blob = dataUrlToBlob(imageDataUrl);
  const out = await pipe(blob, { max_new_tokens: 40 });
  const row = Array.isArray(out) ? out[0] : out;
  const text = (row?.generated_text || '').trim() || 'No caption';
  onProgress?.(100, 'Done');
  return { text, model: CAPTION_MODEL };
}

const SKIP_LABELS = new Set([
  'wall',
  'floor',
  'ceiling',
  'sky',
  'road',
  'sidewalk',
  'earth',
  'ground',
  'water',
  'sea',
  'river',
  'background',
]);

function maskToDataUrl(
  mask: { data: Float32Array | Uint8ClampedArray; width: number; height: number }
): string {
  const { width, height, data } = mask;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const img = ctx.createImageData(width, height);
  const n = width * height;
  for (let i = 0; i < n; i++) {
    const v = data[i] <= 1 ? Math.round(data[i] * 255) : Math.round(data[i]);
    const o = i * 4;
    img.data[o] = v;
    img.data[o + 1] = v;
    img.data[o + 2] = v;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function offlineSegment(
  imageDataUrl: string,
  onProgress?: (pct: number, text: string) => void
): Promise<OfflineSegmentResult> {
  const pipe = await ensureSegmentPipeline(onProgress);
  onProgress?.(80, 'Segmenting…');
  const blob = dataUrlToBlob(imageDataUrl);
  const parts = await pipe(blob);
  if (!parts?.length) throw new Error('Segmenter returned no regions');

  // Prefer a non-background class with the largest mask mass
  let best = parts[0];
  let bestMass = -1;
  for (const p of parts) {
    const label = (p.label || '').toLowerCase();
    if (SKIP_LABELS.has(label)) continue;
    let mass = 0;
    const d = p.mask.data;
    for (let i = 0; i < d.length; i++) mass += d[i] > 0.5 ? 1 : 0;
    if (mass > bestMass) {
      bestMass = mass;
      best = p;
    }
  }

  const maskDataUrl = maskToDataUrl(best.mask);
  onProgress?.(100, 'Done');
  return { maskDataUrl, label: best.label || 'subject', model: SEGMENT_MODEL };
}
