import type { Layer, Psd, Color, LinkedFile } from 'ag-psd';
import { clamp01, layerStylesToPsdEffects } from './psdEffects';
import type {
  AdjustmentLayer,
  BlendMode,
  EditorLayer,
  ImageLayer,
  TextLayer,
} from '../types/editor';

async function loadAgPsd() {
  return import('ag-psd');
}

let canvasReady = false;

async function ensureCanvasFactory(): Promise<void> {
  if (canvasReady) return;
  const { initializeCanvas } = await loadAgPsd();
  canvasReady = true;
  initializeCanvas(
    (width, height) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      return canvas;
    },
    (width, height) => new ImageData(Math.max(1, width), Math.max(1, height))
  );
}

const OUR_BLEND_TO_PSD: Partial<Record<BlendMode, string>> = {
  'source-over': 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color dodge',
  'color-burn': 'color burn',
  'hard-light': 'hard light',
  'soft-light': 'soft light',
  difference: 'difference',
  exclusion: 'exclusion',
  lighter: 'linear dodge',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function hexToRgb(hex: string): Color {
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

async function imageLayerToCanvas(layer: ImageLayer): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to load ${layer.name}`));
    img.src = layer.src;
  });
  const w = Math.max(1, Math.round(layer.width * (layer.scaleX || 1)));
  const h = Math.max(1, Math.round(layer.height * (layer.scaleY || 1)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

function textLayerToCanvas(layer: TextLayer): HTMLCanvasElement {
  const w = Math.max(40, Math.round(layer.width * Math.abs(layer.scaleX || 1)));
  const lineCount = Math.max(1, layer.text.split('\n').length);
  const h = Math.max(
    Math.round(layer.fontSize * layer.lineHeight * lineCount),
    Math.round((layer.height || layer.fontSize) * Math.abs(layer.scaleY || 1))
  );
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const style = layer.fontStyle?.includes('italic') ? 'italic ' : '';
  const weight = layer.fontStyle?.includes('bold') ? 'bold ' : '';
  ctx.font = `${style}${weight}${layer.fontSize}px ${layer.fontFamily || 'Source Sans 3'}`;
  ctx.fillStyle = layer.fill || '#000000';
  ctx.textBaseline = 'top';
  layer.text.split('\n').forEach((line, i) => {
    ctx.fillText(line, 0, i * layer.fontSize * layer.lineHeight);
  });
  return canvas;
}

async function maskCanvasFromSrc(src: string): Promise<HTMLCanvasElement | null> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('mask load failed'));
    img.src = src;
  });
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(img, 0, 0);
  return canvas;
}

function adjustmentToPsd(layer: AdjustmentLayer): Layer['adjustment'] {
  const a = layer.adjustments;
  switch (layer.kind) {
    case 'brightness':
    case 'contrast':
      return {
        type: 'brightness/contrast',
        brightness: a.brightness ?? 0,
        contrast: a.contrast ?? 0,
      };
    case 'levels':
      return {
        type: 'levels',
        channels: a.levels
          ? [
              {
                shadowInput: a.levels.inBlack ?? 0,
                highlightInput: a.levels.inWhite ?? 255,
                shadowOutput: a.levels.outBlack ?? 0,
                highlightOutput: a.levels.outWhite ?? 255,
                midtoneInput: a.levels.inGamma ?? 1,
              },
            ]
          : undefined,
      };
    case 'curves':
      return {
        type: 'curves',
        channels: [
          (a.curves?.rgb || []).map((p) => ({ input: p.x, output: p.y })),
        ],
      };
    case 'hueSaturation':
      return {
        type: 'hue/saturation',
        master: {
          hue: a.hue ?? 0,
          saturation: a.saturation ?? 0,
          lightness: 0,
        },
      };
    case 'invert':
      return { type: 'invert' };
    case 'grayscale':
      return { type: 'black & white' };
    case 'photoFilter':
      return {
        type: 'photo filter',
        color: hexToRgb(layer.photoFilterColor || '#e8a54b'),
        density: Math.round((layer.photoFilterDensity ?? 0.35) * 100),
        preserveLuminosity: layer.photoFilterPreserveLuminosity ?? true,
      };
    case 'gradientMap': {
      const stops = layer.gradientMapStops || [
        { offset: 0, color: '#000000' },
        { offset: 1, color: '#ffffff' },
      ];
      return {
        type: 'gradient map',
        gradientType: 'solid',
        colorStops: stops.map((s) => ({
          color: hexToRgb(s.color),
          location: Math.round(s.offset * 4096),
          midpoint: 50,
        })),
        opacityStops: [
          { opacity: 100, location: 0, midpoint: 50 },
          { opacity: 100, location: 4096, midpoint: 50 },
        ],
      };
    }
    default:
      return { type: 'invert' };
  }
}

interface ExportCtx {
  withSmartObjects: boolean;
  linkedFiles: Map<string, LinkedFile>;
}

function dataUrlToBytes(src: string): Uint8Array | null {
  if (!src.startsWith('data:')) return null;
  try {
    const bin = atob(src.slice(src.indexOf(',') + 1));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function exportOneLayer(layer: EditorLayer, ctx: ExportCtx): Promise<Layer | null> {
  if (layer.type === 'image') {
    const canvas = await imageLayerToCanvas(layer);
    const node: Layer = {
      name: layer.name,
      left: Math.round(layer.x),
      top: Math.round(layer.y),
      right: Math.round(layer.x + canvas.width),
      bottom: Math.round(layer.y + canvas.height),
      opacity: clamp01(layer.opacity),
      hidden: !layer.visible,
      blendMode: (OUR_BLEND_TO_PSD[layer.blendMode] ?? 'normal') as Layer['blendMode'],
      canvas,
      ...(layerStylesToPsdEffects(layer.styles) ? { effects: layerStylesToPsdEffects(layer.styles) } : {}),
    };
    if (layer.smartObject && ctx.withSmartObjects) {
      const id = layer.smartObjectInstanceId || `so_${layer.id}`;
      const w = canvas.width;
      const h = canvas.height;
      const l = node.left ?? 0;
      const t = node.top ?? 0;
      // Stub: the placed layer points at a PNG linked file holding the SO source
      node.placedLayer = {
        id,
        placed: id,
        type: 'raster',
        transform: [l, t, l + w, t, l + w, t + h, l, t + h],
        width: layer.width,
        height: layer.height,
      };
      if (!ctx.linkedFiles.has(id)) {
        const bytes = dataUrlToBytes(layer.smartObjectSrc || layer.originalSrc || layer.src);
        if (bytes) {
          ctx.linkedFiles.set(id, { id, name: `${layer.name}.png`, type: 'png', data: bytes });
        }
      }
    }
    if (layer.hasLayerMask && layer.layerMaskSrc) {
      const maskCanvas = await maskCanvasFromSrc(layer.layerMaskSrc);
      if (maskCanvas) {
        node.mask = { canvas: maskCanvas, positionRelativeToLayer: true } as Layer['mask'];
      }
    }
    return node;
  }

  if (layer.type === 'text') {
    const canvas = textLayerToCanvas(layer);
    const fontName = (layer.fontFamily || 'SourceSans3').replace(/\s+/g, '') + 'MT';
    return {
      name: layer.name,
      left: Math.round(layer.x),
      top: Math.round(layer.y),
      right: Math.round(layer.x + canvas.width),
      bottom: Math.round(layer.y + canvas.height),
      opacity: clamp01(layer.opacity),
      hidden: !layer.visible,
      blendMode: (OUR_BLEND_TO_PSD[layer.blendMode] ?? 'normal') as Layer['blendMode'],
      // Raster preview so hosts without type engine still see something
      canvas,
      ...(layerStylesToPsdEffects(layer.styles) ? { effects: layerStylesToPsdEffects(layer.styles) } : {}),
      text: {
        text: layer.text,
        transform: [1, 0, 0, 1, Math.round(layer.x), Math.round(layer.y)],
        style: {
          font: { name: fontName },
          fontSize: layer.fontSize,
          fillColor: hexToRgb(layer.fill || '#000000'),
        },
        paragraphStyle: {
          justification:
            layer.align === 'center' ? 'center' : layer.align === 'right' ? 'right' : 'left',
        },
      },
    };
  }

  if (layer.type === 'adjustment') {
    return {
      name: layer.name,
      left: 0,
      top: 0,
      right: Math.round(layer.width),
      bottom: Math.round(layer.height),
      opacity: clamp01(layer.opacity),
      hidden: !layer.visible,
      blendMode: (OUR_BLEND_TO_PSD[layer.blendMode] ?? 'normal') as Layer['blendMode'],
      adjustment: adjustmentToPsd(layer),
    };
  }

  return null;
}

async function buildPsdChildren(
  layers: EditorLayer[],
  parentGroupId: string | null,
  ctx: ExportCtx
): Promise<Layer[]> {
  const siblings = layers.filter(
    (l) =>
      (l.parentGroupId ?? null) === parentGroupId &&
      l.type !== 'drawing' &&
      l.type !== 'shape' &&
      l.type !== 'path' &&
      l.type !== 'gradient' &&
      l.type !== 'lottie'
  );
  const children: Layer[] = [];
  for (const layer of siblings) {
    if (layer.type === 'group') {
      const nested = await buildPsdChildren(layers, layer.id, ctx);
      children.push({
        name: layer.name,
        opacity: clamp01(layer.opacity),
        hidden: !layer.visible,
        blendMode: 'pass through',
        children: nested,
      });
      continue;
    }
    const node = await exportOneLayer(layer, ctx);
    if (node) children.push(node);
  }
  return children;
}

/**
 * PSD export: image + editable text + adjustment descriptors + group folders + masks.
 * Layer styles → PSD effects; smart objects → placed-layer stubs (best effort).
 * Shape/drawing/path/gradient/lottie/video still omitted.
 */
export async function exportPsdPartial(options: {
  title: string;
  width: number;
  height: number;
  layers: EditorLayer[];
}): Promise<Blob> {
  const { writePsd } = await loadAgPsd();
  await ensureCanvasFactory();

  const build = async (withSmartObjects: boolean) => {
    const ctx: ExportCtx = { withSmartObjects, linkedFiles: new Map() };
    const children = await buildPsdChildren(options.layers, null, ctx);
    const psd: Psd = {
      width: options.width,
      height: options.height,
      children,
      ...(ctx.linkedFiles.size ? { linkedFiles: [...ctx.linkedFiles.values()] } : {}),
    };
    return writePsd(psd);
  };

  let buffer: Uint8Array | ArrayBuffer;
  try {
    buffer = await build(options.layers.some((l) => l.type === 'image' && l.smartObject));
  } catch (err) {
    // Placed-layer stubs are best-effort — retry as plain raster layers
    console.warn('PSD export with smart-object stubs failed, retrying flat', err);
    buffer = await build(false);
  }
  return new Blob([new Uint8Array(buffer)], { type: 'image/vnd.adobe.photoshop' });
}

export function downloadPsdBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.psd') ? fileName : `${fileName}.psd`;
  a.click();
  URL.revokeObjectURL(url);
}
