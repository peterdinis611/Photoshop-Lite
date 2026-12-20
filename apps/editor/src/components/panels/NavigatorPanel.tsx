import React, { useCallback, useEffect, useRef, useState } from 'react';
import { exportDocumentToDataUrl, getStage } from '@photoshop-lite/editor-konva';
import { useEditorStore } from '../../store/editorStore';

export const NavigatorPanel: React.FC = () => {
  const layers = useEditorStore((s) => s.layers);
  const canvasWidth = useEditorStore((s) => s.canvasWidth);
  const canvasHeight = useEditorStore((s) => s.canvasHeight);
  const backgroundColor = useEditorStore((s) => s.backgroundColor);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const setPan = useEditorStore((s) => s.setPan);
  const setZoom = useEditorStore((s) => s.setZoom);
  const isDocumentOpen = useEditorStore((s) => s.isDocumentOpen);

  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const sourceKey = `${canvasWidth}x${canvasHeight}:${backgroundColor}:${layers
    .map((l) => `${l.id}${l.visible ? 1 : 0}${l.opacity}${l.x}${l.y}${'src' in l ? String((l as { src?: string }).src).length : 0}`)
    .join('|')}`;

  useEffect(() => {
    if (!isDocumentOpen || layers.length === 0) {
      setSrc(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const url = await exportDocumentToDataUrl({
          format: 'jpeg',
          quality: 0.72,
          scale: Math.min(1, 220 / Math.max(canvasWidth, canvasHeight)),
          transparentBackground: backgroundColor === 'transparent',
          backgroundColor: backgroundColor === 'transparent' ? 'transparent' : backgroundColor,
          canvasWidth,
          canvasHeight,
        });
        if (!cancelled) setSrc(url);
      } catch {
        if (!cancelled) setSrc(null);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceKey, isDocumentOpen, layers.length, canvasWidth, canvasHeight, backgroundColor]);

  const panToDoc = useCallback(
    (docX: number, docY: number) => {
      const stage = getStage();
      if (!stage) return;
      setPan({
        x: stage.width() / 2 - docX * zoom,
        y: stage.height() / 2 - docY * zoom,
      });
    },
    [setPan, zoom]
  );

  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width;
    const ny = (e.clientY - r.top) / r.height;
    panToDoc(nx * canvasWidth, ny * canvasHeight);
  };

  const stage = getStage();
  const vis = stage
    ? {
        x: -pan.x / zoom,
        y: -pan.y / zoom,
        w: stage.width() / zoom,
        h: stage.height() / zoom,
      }
    : null;

  const aspect = canvasWidth / Math.max(1, canvasHeight);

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
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons !== 1) return;
            onPointer(e);
          }}
        >
          {src ? (
            <img src={src} alt="" className="absolute inset-0 w-full h-full object-fill pointer-events-none" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-ui text-[var(--text-faint)]">
              {busy ? 'sampling…' : 'No preview'}
            </div>
          )}
          {vis && (
            <div
              className="absolute border border-[var(--accent-hot)] shadow-[0_0_0_999px_rgba(8,8,10,0.45)] pointer-events-none"
              style={{
                left: `${(vis.x / canvasWidth) * 100}%`,
                top: `${(vis.y / canvasHeight) * 100}%`,
                width: `${(vis.w / canvasWidth) * 100}%`,
                height: `${(vis.h / canvasHeight) * 100}%`,
              }}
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
