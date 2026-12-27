import { useEffect, useState } from 'react';
import { captureNodeCanvas, useKonvaStage } from '@photoshop-lite/editor-konva';
import { useEditorStore } from '../store/editorStore';

/** Rasterize a Konva layer node into a data URL for the layers list. */
export function useLayerThumb(layerId: string, visible: boolean): string | null {
  const { stage } = useKonvaStage();
  const layers = useEditorStore((s) => s.layers);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!stage || !visible) {
      setSrc(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const canvas = captureNodeCanvas(stage, layerId, 2);
      if (!canvas) {
        setSrc(null);
        return;
      }
      try {
        setSrc(canvas.toDataURL('image/png'));
      } catch {
        setSrc(null);
      }
    }, 160);
    return () => window.clearTimeout(timer);
  }, [stage, layerId, visible, layers]);

  return src;
}
