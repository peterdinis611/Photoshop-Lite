/**
 * Offline "generative" fallbacks — no network, no model download.
 * - Upscale wraps editor-core's bicubic + unsharp super-resolution.
 * - Inpaint wraps the local content-aware fill (annulus patch sampling).
 */
import {
  clientSideSuperResolution,
  contentAwareFillSelection,
} from '@photoshop-lite/editor-core';
import type { SelectionShape } from '@photoshop-lite/shared-types';

export type OfflineUpscaleResult = { src: string; scale: number; model: string };
export type OfflineInpaintResult = { src: string; model: string };

export async function offlineUpscale(
  src: string,
  scale: 2 | 4 | number = 2
): Promise<OfflineUpscaleResult> {
  const factor = Math.max(1, Math.min(8, scale));
  const out = await clientSideSuperResolution(src, factor);
  return { src: out, scale: factor, model: 'local-bicubic-unsharp' };
}

/**
 * Local inpaint: fills the selection from surrounding texture.
 * `layerX/layerY` are the image layer's document-space origin.
 */
export async function offlineInpaint(
  src: string,
  layerX: number,
  layerY: number,
  selection: SelectionShape,
  options?: { iterations?: number }
): Promise<OfflineInpaintResult> {
  const out = await contentAwareFillSelection(src, layerX, layerY, selection, {
    iterations: options?.iterations ?? 3,
  });
  return { src: out, model: 'local-content-aware-fill' };
}
