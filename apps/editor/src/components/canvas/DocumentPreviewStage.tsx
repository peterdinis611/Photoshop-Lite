import React, { useMemo } from 'react';
import { Layer, Rect, Stage } from 'react-konva';
import type Konva from 'konva';
import type { EditorLayer } from '../../types/editor';
import { DocumentLayers } from './DocumentLayers';

interface DocumentPreviewStageProps {
  layers: EditorLayer[];
  canvasWidth: number;
  canvasHeight: number;
  backgroundColor: string;
  width: number;
  height: number;
  foldAdjustments?: boolean;
  listening?: boolean;
  overlay?: React.ReactNode;
  onDocumentPointer?: (docX: number, docY: number, evt: Konva.KonvaEventObject<PointerEvent>) => void;
}

/** Fit-to-box react-konva stage that redraws the document without editor chrome. */
export const DocumentPreviewStage: React.FC<DocumentPreviewStageProps> = ({
  layers,
  canvasWidth,
  canvasHeight,
  backgroundColor,
  width,
  height,
  foldAdjustments = true,
  listening = false,
  overlay,
  onDocumentPointer,
}) => {
  const scale = useMemo(() => {
    if (canvasWidth <= 0 || canvasHeight <= 0 || width <= 0 || height <= 0) return 1;
    return Math.min(width / canvasWidth, height / canvasHeight);
  }, [canvasWidth, canvasHeight, width, height]);

  const offsetX = (width - canvasWidth * scale) / 2;
  const offsetY = (height - canvasHeight * scale) / 2;

  const emitDocPointer = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (!onDocumentPointer) return;
    const pointer = e.target.getStage()?.getPointerPosition();
    if (!pointer || scale <= 0) return;
    onDocumentPointer((pointer.x - offsetX) / scale, (pointer.y - offsetY) / scale, e);
  };

  return (
    <Stage
      width={Math.max(1, width)}
      height={Math.max(1, height)}
      listening={listening}
      onPointerDown={listening ? emitDocPointer : undefined}
      onPointerMove={listening ? emitDocPointer : undefined}
    >
      <Layer x={offsetX} y={offsetY} scaleX={scale} scaleY={scale} listening={false}>
        <Rect
          x={0}
          y={0}
          width={canvasWidth}
          height={canvasHeight}
          fill={backgroundColor === 'transparent' ? '#1f2128' : backgroundColor}
          listening={false}
          perfectDrawEnabled={false}
        />
        <DocumentLayers layers={layers} preview foldAdjustments={foldAdjustments} />
        {overlay}
      </Layer>
    </Stage>
  );
};
