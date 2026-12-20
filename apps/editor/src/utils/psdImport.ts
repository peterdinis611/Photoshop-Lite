import type { AdjustmentLayerKind, BlendMode, GradientMapStop, LayerStyles } from '../types/editor';
import { psdEffectsToLayerStyles } from './psdEffects';
import { DEFAULT_ADJUSTMENTS, DEFAULT_CURVES, DEFAULT_LEVELS } from '@photoshop-lite/editor-core';

export interface PsdImportedImage {
  kind: 'image';
  name: string;
  parentGroupId?: string;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  blendMode: BlendMode;
  hasLayerMask?: boolean;
  layerMaskSrc?: string;
  styles?: LayerStyles;
  /** From a PSD placedLayer: raster contents embedded as a smart object. */
  smartObject?: boolean;
  smartObjectInstanceId?: string;
}

export interface PsdImportedText {
  kind: 'text';
  name: string;
  parentGroupId?: string;
  text: string;
  fontFamily: string;
  fontSize: number;
  fill: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  blendMode: BlendMode;
  align: 'left' | 'center' | 'right' | 'justify';
  styles?: LayerStyles;
}

export interface PsdImportedAdjustment {
  kind: 'adjustment';
  name: string;
  parentGroupId?: string;
  adjustmentKind: AdjustmentLayerKind;
  opacity: number;
  visible: boolean;
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  brightness?: number;
  contrast?: number;
  hue?: number;
  saturation?: number;
  invert?: boolean;
  grayscale?: boolean;
  gradientMapStops?: GradientMapStop[];
  photoFilterColor?: string;
  photoFilterDensity?: number;
  photoFilterPreserveLuminosity?: boolean;
}

/** @deprecated use PsdImportedImage — kept for callers that only expect raster layers */
export type PsdImportedLayer = PsdImportedImage;

export interface PsdImportedGroupStub {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
}

export interface PsdImportResult {
  width: number;
  height: number;
  /** Raster layers only (backward compatible). */
  layers: PsdImportedImage[];
  /** Full stack including text + adjustments (document order). */
  nodes: Array<PsdImportedImage | PsdImportedText | PsdImportedAdjustment>;
  groupStubs: PsdImportedGroupStub[];
  title: string;
  flattened: boolean;
}

let canvasReady = false;

async function loadAgPsd() {
  return import('ag-psd');
}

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

function titleFromFile(file: File): string {
  const base = file.name.replace(/\.psd$/i, '').trim();
  return base || 'Untitled PSD';
}

const PSD_BLEND_MAP: Record<string, BlendMode> = {
  normal: 'source-over',
  dissolve: 'source-over',
  darken: 'darken',
  multiply: 'multiply',
  colorburn: 'color-burn',
  'color burn': 'color-burn',
  linearburn: 'color-burn',
  lightendarken: 'overlay',
  lighten: 'lighten',
  screen: 'screen',
  colordodge: 'color-dodge',
  'color dodge': 'color-dodge',
  overlay: 'overlay',
  softlight: 'soft-light',
  'soft light': 'soft-light',
  hardlight: 'hard-light',
  'hard light': 'hard-light',
  difference: 'difference',
  exclusion: 'exclusion',
  lineardodge: 'lighter',
  'linear dodge': 'lighter',
  add: 'lighter',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function mapPsdBlendMode(raw: string | undefined): BlendMode {
  if (!raw) return 'source-over';
  const key = raw.toLowerCase().replace(/[\s_-]+/g, '');
  return PSD_BLEND_MAP[key] ?? PSD_BLEND_MAP[raw.toLowerCase()] ?? 'source-over';
}

function rgbToHex(c: { r?: number; g?: number; b?: number } | undefined): string {
  if (!c) return '#000000';
  const r = Math.round(c.r ?? 0);
  const g = Math.round(c.g ?? 0);
  const b = Math.round(c.b ?? 0);
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function colorFromPsd(color: import('ag-psd').Color | undefined): string {
  if (!color) return '#000000';
  if ('r' in color) return rgbToHex(color);
  return '#000000';
}

function mapAdjustment(
  adj: import('ag-psd').AdjustmentLayer,
  docW: number,
  docH: number,
  base: {
    name: string;
    parentGroupId?: string;
    opacity: number;
    visible: boolean;
    blendMode: BlendMode;
    x: number;
    y: number;
  }
): PsdImportedAdjustment | null {
  const common = {
    kind: 'adjustment' as const,
    name: base.name,
    parentGroupId: base.parentGroupId,
    opacity: base.opacity,
    visible: base.visible,
    blendMode: base.blendMode,
    x: base.x,
    y: base.y,
    width: docW,
    height: docH,
  };

  switch (adj.type) {
    case 'brightness/contrast':
      return {
        ...common,
        adjustmentKind: 'brightness',
        brightness: adj.brightness ?? 0,
        contrast: adj.contrast ?? 0,
      };
    case 'levels':
      return { ...common, adjustmentKind: 'levels' };
    case 'curves':
      return { ...common, adjustmentKind: 'curves' };
    case 'hue/saturation':
      return {
        ...common,
        adjustmentKind: 'hueSaturation',
        hue: adj.master?.hue ?? 0,
        saturation: adj.master?.saturation ?? 0,
      };
    case 'invert':
      return { ...common, adjustmentKind: 'invert', invert: true };
    case 'black & white':
      return { ...common, adjustmentKind: 'grayscale', grayscale: true };
    case 'photo filter':
      return {
        ...common,
        adjustmentKind: 'photoFilter',
        photoFilterColor: colorFromPsd(adj.color),
        photoFilterDensity: (adj.density ?? 25) / 100,
        photoFilterPreserveLuminosity: adj.preserveLuminosity ?? true,
      };
    case 'gradient map': {
      const stops: GradientMapStop[] = (adj.colorStops || []).map((s) => ({
        offset: Math.max(0, Math.min(1, (s.location ?? 0) / 4096)),
        color: colorFromPsd(s.color),
      }));
      return {
        ...common,
        adjustmentKind: 'gradientMap',
        gradientMapStops:
          stops.length >= 2
            ? stops
            : [
                { offset: 0, color: '#000000' },
                { offset: 1, color: '#ffffff' },
              ],
      };
    }
    default:
      return null;
  }
}

type CollectOut = Array<PsdImportedImage | PsdImportedText | PsdImportedAdjustment>;

function collectLayers(
  nodes: import('ag-psd').Layer[] | undefined,
  parentVisible: boolean,
  out: CollectOut,
  groups: PsdImportedGroupStub[],
  docW: number,
  docH: number,
  parentGroupId?: string
): void {
  if (!nodes) return;
  nodes.forEach((node, index) => {
    const visible = parentVisible && !node.hidden;
    const opacity = node.opacity == null ? 1 : Math.min(1, Math.max(0, node.opacity));
    const blendMode = mapPsdBlendMode(node.blendMode as string | undefined);
    const left = node.left ?? 0;
    const top = node.top ?? 0;

    if (node.children?.length) {
      const groupId = `psd_grp_${groups.length}`;
      groups.push({
        id: groupId,
        name: node.name?.trim() || `Group ${groups.length + 1}`,
        visible,
        opacity,
      });
      collectLayers(node.children, visible, out, groups, docW, docH, groupId);
      return;
    }

    const name = node.name?.trim() || `Layer ${out.length + index + 1}`;
    const styles = psdEffectsToLayerStyles(node.effects);
    const baseMeta = {
      name,
      ...(parentGroupId ? { parentGroupId } : {}),
      opacity,
      visible,
      blendMode,
      x: Math.round(left),
      y: Math.round(top),
    };

    if (node.adjustment) {
      const mapped = mapAdjustment(node.adjustment, docW, docH, baseMeta);
      if (mapped) {
        out.push(mapped);
        return;
      }
    }

    if (node.text?.text) {
      const style = node.text.style;
      const fontSize = style?.fontSize ?? 24;
      const fill = colorFromPsd(style?.fillColor);
      const fontFamily = style?.font?.name?.replace(/MT$/, '') || 'Source Sans 3';
      const justify = node.text.paragraphStyle?.justification;
      const align =
        justify === 'center' ? 'center' : justify === 'right' ? 'right' : 'left';
      const w = Math.max(
        40,
        Math.round((node.right ?? left + 200) - left) || Math.round(fontSize * (node.text.text.length || 8) * 0.55)
      );
      const lineCount = Math.max(1, node.text.text.split('\n').length);
      const h = Math.max(Math.round(fontSize * 1.3 * lineCount), Math.round((node.bottom ?? top + fontSize) - top));
      out.push({
        kind: 'text',
        ...baseMeta,
        text: node.text.text,
        fontFamily,
        fontSize,
        fill,
        width: w,
        height: h,
        align,
        ...(styles ? { styles } : {}),
      });
      return;
    }

    const canvas = node.canvas;
    if (!canvas || canvas.width < 1 || canvas.height < 1) return;

    const maskCanvas = node.mask?.canvas;
    out.push({
      kind: 'image',
      ...baseMeta,
      src: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
      ...(styles ? { styles } : {}),
      ...(node.placedLayer
        ? { smartObject: true, smartObjectInstanceId: `psd_${node.placedLayer.id}` }
        : {}),
      ...(maskCanvas && maskCanvas.width > 0 && maskCanvas.height > 0
        ? {
            hasLayerMask: true,
            layerMaskSrc: maskCanvas.toDataURL('image/png'),
          }
        : {}),
    });
  });
}

/**
 * Imports a .psd file. Tries to decode each layer's pixels / text / adjustments;
 * falls back to the flattened composite when nothing is readable.
 */
export async function importPsdFile(file: File): Promise<PsdImportResult> {
  const { readPsd } = await loadAgPsd();
  await ensureCanvasFactory();
  const buffer = await file.arrayBuffer();
  const title = titleFromFile(file);

  const tryRead = (layersWanted: boolean) =>
    readPsd(buffer, {
      skipLayerImageData: !layersWanted,
      skipCompositeImageData: false,
      skipThumbnail: true,
      skipLinkedFilesData: true,
    });

  let width = 0;
  let height = 0;
  const nodes: CollectOut = [];
  const groupStubs: PsdImportedGroupStub[] = [];
  let compositeCanvas: HTMLCanvasElement | undefined;

  try {
    const psd = tryRead(true);
    width = psd.width;
    height = psd.height;
    compositeCanvas = psd.canvas;
    collectLayers(psd.children, true, nodes, groupStubs, width, height);
  } catch (err) {
    console.warn('PSD layer decode failed, falling back to composite', err);
  }

  if (nodes.length > 0) {
    const layers = nodes.filter((n): n is PsdImportedImage => n.kind === 'image');
    return { width, height, layers, nodes, groupStubs, title, flattened: false };
  }

  if (!compositeCanvas) {
    try {
      const psd = tryRead(false);
      width = psd.width;
      height = psd.height;
      compositeCanvas = psd.canvas;
    } catch (err) {
      throw new Error(
        `Could not read PSD: ${err instanceof Error ? err.message : 'unsupported file'}`
      );
    }
  }

  if (!compositeCanvas) {
    throw new Error('This PSD has no flattened preview and its layers could not be decoded.');
  }

  const flat: PsdImportedImage = {
    kind: 'image',
    name: 'Background',
    src: compositeCanvas.toDataURL('image/png'),
    x: 0,
    y: 0,
    width: compositeCanvas.width,
    height: compositeCanvas.height,
    opacity: 1,
    visible: true,
    blendMode: 'source-over',
  };

  return {
    width: width || compositeCanvas.width,
    height: height || compositeCanvas.height,
    layers: [flat],
    nodes: [flat],
    groupStubs: [],
    title,
    flattened: true,
  };
}

/** Helpers for applying imported adjustment params onto store defaults. */
export function adjustmentsFromPsdImport(node: PsdImportedAdjustment) {
  const adjustments = { ...DEFAULT_ADJUSTMENTS };
  if (node.adjustmentKind === 'curves') adjustments.curves = structuredClone(DEFAULT_CURVES);
  if (node.adjustmentKind === 'levels') adjustments.levels = { ...DEFAULT_LEVELS };
  if (node.brightness != null) adjustments.brightness = node.brightness;
  if (node.contrast != null) adjustments.contrast = node.contrast;
  if (node.hue != null) adjustments.hue = node.hue;
  if (node.saturation != null) adjustments.saturation = node.saturation;
  if (node.invert) adjustments.invert = true;
  if (node.grayscale) adjustments.grayscale = true;
  return adjustments;
}
