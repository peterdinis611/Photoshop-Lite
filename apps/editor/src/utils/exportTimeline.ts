import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import type { EditorLayer, TimelineFrame } from '../types/editor';
import { exportDocumentToDataUrl } from '@photoshop-lite/editor-konva';
import { downloadBlob } from './exportExtended';
import { useEditorStore } from '../store/editorStore';

async function withFrameVisibility<T>(
  frame: TimelineFrame,
  run: () => Promise<T>
): Promise<T> {
  const st = useEditorStore.getState();
  const prev = st.layers.map((l) => ({ id: l.id, visible: l.visible }));
  const ids = new Set(frame.visibleLayerIds);
  for (const l of st.layers) {
    const want = ids.has(l.id);
    if (l.visible !== want) st.updateLayer(l.id, { visible: want });
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    return await run();
  } finally {
    for (const p of prev) {
      const cur = useEditorStore.getState().layers.find((l) => l.id === p.id);
      if (cur && cur.visible !== p.visible) {
        useEditorStore.getState().updateLayer(p.id, { visible: p.visible });
      }
    }
  }
}

async function renderFrameDataUrl(
  frame: TimelineFrame,
  opts: {
    canvasWidth: number;
    canvasHeight: number;
    backgroundColor: string;
  }
): Promise<string> {
  return withFrameVisibility(frame, () =>
    exportDocumentToDataUrl({
      canvasWidth: opts.canvasWidth,
      canvasHeight: opts.canvasHeight,
      backgroundColor: opts.backgroundColor,
      format: 'png',
      quality: 1,
      scale: 1,
      transparentBackground: opts.backgroundColor === 'transparent',
    })
  );
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('frame load failed'));
    img.src = src;
  });
  return img;
}

/** Record timeline frames to WebM via MediaRecorder. */
export async function exportTimelineWebM(opts: {
  frames: TimelineFrame[];
  layers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  fileName?: string;
}): Promise<void> {
  if (opts.frames.length === 0) throw new Error('No timeline frames');
  const canvas = document.createElement('canvas');
  canvas.width = opts.canvasWidth;
  canvas.height = opts.canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const stream = canvas.captureStream(30);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });
  recorder.start();

  for (const frame of opts.frames) {
    const url = await renderFrameDataUrl(frame, opts);
    const img = await loadImage(url);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    await new Promise((r) => setTimeout(r, Math.max(80, frame.durationMs)));
  }
  recorder.stop();
  const blob = await done;
  downloadBlob(blob, `${opts.fileName || 'timeline'}.webm`);
}

/** Animated GIF via gifenc. */
export async function exportTimelineGif(opts: {
  frames: TimelineFrame[];
  layers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  fileName?: string;
}): Promise<void> {
  if (opts.frames.length === 0) throw new Error('No timeline frames');
  const w = opts.canvasWidth;
  const h = opts.canvasHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable');

  const gif = GIFEncoder();
  for (const frame of opts.frames) {
    const url = await renderFrameDataUrl(frame, opts);
    const img = await loadImage(url);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, w, h, {
      palette,
      delay: Math.max(2, Math.round(frame.durationMs / 10)),
    });
  }
  gif.finish();
  const bytes = gif.bytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  downloadBlob(new Blob([copy], { type: 'image/gif' }), `${opts.fileName || 'timeline'}.gif`);
}
