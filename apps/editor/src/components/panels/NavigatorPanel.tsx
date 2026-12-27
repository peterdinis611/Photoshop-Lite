import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Rect } from 'react-konva';
import { useKonvaStage } from '@photoshop-lite/editor-konva';
import { useEditorStore } from '../../store/editorStore';
import { DocumentPreviewStage } from '../canvas/DocumentPreviewStage';

export const NavigatorPanel: React.FC = () => {
  const canvasWidth = useEditorStore((s) => s.canvasWidth);
  const canvasHeight = useEditorStore((s) => s.canvasHeight);
  const backgroundColor = useEditorStore((s) => s.backgroundColor);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const setPan = useEditorStore((s) => s.setPan);
  const setZoom = useEditorStore((s) => s.setZoom);
  const isDocumentOpen = useEditorStore((s) => s.isDocumentOpen);
  const layers = useEditorStore((s) => s.layers);
  const { stage } = useKonvaStage();

  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 220, height: 140 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setBox({
        width: Math.max(1, Math.round(entry.contentRect.width)),
        height: Math.max(1, Math.round(entry.contentRect.height)),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const panToDoc = useCallback(
    (docX: number, docY: number) => {
      if (!stage) return;
      setPan({
        x: stage.width() / 2 - docX * zoom,
        y: stage.height() / 2 - docY * zoom,
      });
    },
    [setPan, stage, zoom]
  );

  const vis =
    stage && canvasWidth > 0
      ? {
          x: -pan.x / zoom,
          y: -pan.y / zoom,
          w: stage.width() / zoom,
          h: stage.height() / zoom,
        }
      : null;
  const previewScale = Math.min(
    box.width / Math.max(1, canvasWidth),
    box.height / Math.max(1, canvasHeight)
  );

  const aspect = canvasWidth / Math.max(1, canvasHeight);
  const empty = !isDocumentOpen || layers.length === 0;

  return (
    <div className="flex flex-col h-full bg-[var(--bg-panel)] select-none text-xs animate-panel-in">
      <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-toolbar)]">
        <div className="flex items-center justify-between">
          <div className="font-display font-bold text-[var(--text-primary)] text-[12px]">Navigator</div>
          <span className="font-mono-ui text-[10px] text-[var(--accent-hot)] tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
        </div>
        <p className="text-[10px] text-[var(--text-faint)] mt-0.5">
          Click the plate to jump the viewport. Amber frame is what you see.
        </p>
      </div>

      <div className="p-3 flex flex-col gap-3">
        <div
          ref={boxRef}
          role="application"
          aria-label="Document navigator"
          className="relative w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-app)] cursor-crosshair"
          style={{ aspectRatio: `${aspect}` }}
        >
          {empty ? (
            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-ui text-[var(--text-faint)]">
              No preview
            </div>
          ) : (
            <DocumentPreviewStage
              layers={layers}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              backgroundColor={backgroundColor}
              width={box.width}
              height={box.height}
              listening
              onDocumentPointer={(docX, docY, e) => {
                if (e.type === 'pointermove' && e.evt.buttons !== 1) return;
                panToDoc(docX, docY);
              }}
              overlay={
                vis ? (
                  <>
                    <Rect
                      x={0}
                      y={0}
                      width={canvasWidth}
                      height={Math.max(0, vis.y)}
                      fill="rgba(8,8,10,0.45)"
                      listening={false}
                    />
                    <Rect
                      x={0}
                      y={vis.y + vis.h}
                      width={canvasWidth}
                      height={Math.max(0, canvasHeight - (vis.y + vis.h))}
                      fill="rgba(8,8,10,0.45)"
                      listening={false}
                    />
                    <Rect
                      x={0}
                      y={vis.y}
                      width={Math.max(0, vis.x)}
                      height={vis.h}
                      fill="rgba(8,8,10,0.45)"
                      listening={false}
                    />
                    <Rect
                      x={vis.x + vis.w}
                      y={vis.y}
                      width={Math.max(0, canvasWidth - (vis.x + vis.w))}
                      height={vis.h}
                      fill="rgba(8,8,10,0.45)"
                      listening={false}
                    />
                    <Rect
                      x={vis.x}
                      y={vis.y}
                      width={vis.w}
                      height={vis.h}
                      stroke="#e8a84a"
                      strokeWidth={1.25 / Math.max(0.01, previewScale)}
                      listening={false}
                    />
                  </>
                ) : null
              }
            />
          )}
        </div>

        <label className="flex items-center gap-2">
          <span className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--text-faint)] w-10">
            Zoom
          </span>
          <input
            type="range"
            min={10}
            max={400}
            value={Math.round(zoom * 100)}
            onChange={(e) => setZoom(Number(e.target.value) / 100)}
            className="flex-1 accent-[var(--accent)]"
          />
        </label>

        <div className="font-mono-ui text-[10px] text-[var(--text-faint)]">
          {canvasWidth} × {canvasHeight} px
        </div>
      </div>
    </div>
  );
};
