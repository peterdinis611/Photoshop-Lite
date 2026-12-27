import type Konva from 'konva';

export interface DocumentCaptureOptions {
  width: number;
  height: number;
  pixelRatio?: number;
}

function hideChrome(stage: Konva.Stage): () => void {
  const ui = stage.findOne<Konva.Layer>('#export-ui');
  const guides = stage.findOne('#export-guides');
  const uiVisible = ui?.visible();
  const guidesVisible = guides?.visible();
  ui?.visible(false);
  guides?.visible(false);
  return () => {
    if (ui && uiVisible !== undefined) ui.visible(uiVisible);
    if (guides && guidesVisible !== undefined) guides.visible(guidesVisible);
  };
}

/**
 * Snapshot the document content layer in document space (zoom/pan stripped).
 * Restores the live stage transform after the capture.
 */
export function captureDocumentCanvas(
  stage: Konva.Stage,
  options: DocumentCaptureOptions
): HTMLCanvasElement | null {
  const content = stage.findOne<Konva.Layer>('#export-content');
  if (!content) return null;

  const prev = {
    x: content.x(),
    y: content.y(),
    scaleX: content.scaleX(),
    scaleY: content.scaleY(),
  };
  const restoreChrome = hideChrome(stage);

  try {
    content.position({ x: 0, y: 0 });
    content.scale({ x: 1, y: 1 });
    content.batchDraw();
    return content.toCanvas({
      x: 0,
      y: 0,
      width: options.width,
      height: options.height,
      pixelRatio: options.pixelRatio ?? 1,
    });
  } finally {
    content.position({ x: prev.x, y: prev.y });
    content.scale({ x: prev.scaleX, y: prev.scaleY });
    restoreChrome();
    stage.batchDraw();
  }
}

/** Snapshot one named node (layer group) for a layers-panel thumbnail. */
export function captureNodeCanvas(
  stage: Konva.Stage,
  nodeId: string,
  pixelRatio = 2,
  maxEdge = 64
): HTMLCanvasElement | null {
  const node = stage.findOne(`#${nodeId}`);
  if (!node || !node.isVisible()) return null;
  try {
    // toCanvas rasterizes in stage pixels (includes zoom), so size the thumb from that box.
    const rect = node.getClientRect({ skipShadow: false });
    const edge = Math.max(rect.width, rect.height, 1);
    const ratio = Math.min(pixelRatio, maxEdge / edge);
    return node.toCanvas({ pixelRatio: Math.max(0.05, ratio) });
  } catch {
    return null;
  }
}
