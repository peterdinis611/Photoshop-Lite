import { offlineSegment } from '@photoshop-lite/editor-ai-client';
import type { ToolHandler } from './types';

/**
 * Subject / Object Select: one click runs on-device segmentation and sets a soft mask selection.
 */
export const subjectSelectTool: ToolHandler = {
  id: ['subjectSelect', 'objectSelect'],

  onPointerDown: async (_e, ctx) => {
    const layer = ctx.getSelectedImageLayer();
    if (!layer) return;
    const store = ctx.getStore();
    store.setAIStatus({
      isProcessing: true,
      action: 'segment',
      progress: 5,
      statusText:
        ctx.tool === 'objectSelect' ? 'Object select…' : 'Subject select…',
      error: undefined,
    });
    try {
      const seg = await offlineSegment(layer.src, (progress, statusText) => {
        store.setAIStatus({
          isProcessing: true,
          action: 'segment',
          progress,
          statusText,
        });
      });

      // Map mask to document-space soft selection covering the layer bounds
      const softMaskSrc = await placeMaskOnDocument(
        seg.maskDataUrl,
        layer.x,
        layer.y,
        layer.width * Math.abs(layer.scaleX || 1),
        layer.height * Math.abs(layer.scaleY || 1),
        store.canvasWidth,
        store.canvasHeight
      );

      store.setMarqueeSelection({
        x: layer.x,
        y: layer.y,
        width: layer.width * Math.abs(layer.scaleX || 1),
        height: layer.height * Math.abs(layer.scaleY || 1),
        mode: 'rect',
        softMaskSrc,
      });
      store.setAIStatus({
        isProcessing: false,
        action: null,
        progress: 100,
        statusText: `Selected · ${seg.label}`,
      });
    } catch (err) {
      store.setAIStatus({
        isProcessing: false,
        action: null,
        progress: 0,
        statusText: '',
        error: err instanceof Error ? err.message : 'Subject select failed',
      });
    }
  },

  cursor: () => 'cursor-crosshair',
};

async function placeMaskOnDocument(
  maskSrc: string,
  x: number,
  y: number,
  w: number,
  h: number,
  docW: number,
  docH: number
): Promise<string> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('mask load failed'));
    img.src = maskSrc;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, docW);
  canvas.height = Math.max(1, docH);
  const ctx = canvas.getContext('2d');
  if (!ctx) return maskSrc;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, x, y, w, h);
  return canvas.toDataURL('image/png');
}
