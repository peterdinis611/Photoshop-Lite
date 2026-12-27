import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_ADJUSTMENTS } from '@photoshop-lite/editor-core';
import { useEditorStore } from '../../store/editorStore';
import { GitCompare, X } from 'pulsoicon-react';
import type { EditorLayer } from '../../types/editor';
import { DocumentPreviewStage } from './DocumentPreviewStage';

interface BeforeAfterSliderProps {
  onClose: () => void;
}

function originalLayers(layers: EditorLayer[]): EditorLayer[] {
  return layers.map((layer) => {
    if (layer.type !== 'image') return layer;
    return {
      ...layer,
      src: layer.originalSrc || layer.src,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
    };
  });
}

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({ onClose }) => {
  const { layers, canvasWidth, canvasHeight, backgroundColor } = useEditorStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const sliderXRef = useRef(50);
  const [sliderX, setSliderX] = useState(50);
  const draggingRef = useRef(false);
  const rafRef = useRef(0);
  const beforeLayers = useMemo(() => originalLayers(layers), [layers]);

  const updateSliderFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const pct = (x / rect.width) * 100;
    sliderXRef.current = pct;
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      setSliderX(sliderXRef.current);
    });
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    updateSliderFromClientX(e.clientX);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    updateSliderFromClientX(e.clientX);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    draggingRef.current = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const maxW = Math.min(900, typeof window === 'undefined' ? 900 : window.innerWidth * 0.86);
  const maxH = Math.min(600, typeof window === 'undefined' ? 600 : window.innerHeight * 0.62);
  const fit = Math.min(maxW / Math.max(1, canvasWidth), maxH / Math.max(1, canvasHeight), 1);
  const viewW = Math.max(1, Math.round(canvasWidth * fit));
  const viewH = Math.max(1, Math.round(canvasHeight * fit));

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-panel)] shadow-2xl"
        style={{ maxWidth: '90vw', maxHeight: '85vh' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Before after comparison"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-toolbar)] px-4 py-3">
          <div className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
            <GitCompare size={16} className="text-[var(--accent)]" aria-hidden />
            Before / After
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close comparison"
          >
            <X size={16} />
          </button>
        </div>

        <div
          ref={containerRef}
          className="relative touch-none select-none overflow-hidden"
          style={{ width: viewW, height: viewH }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="absolute inset-0">
            <DocumentPreviewStage
              layers={beforeLayers}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              backgroundColor={backgroundColor}
              width={viewW}
              height={viewH}
              foldAdjustments={false}
            />
          </div>

          <div
            className="absolute inset-0"
            style={{ clipPath: `inset(0 0 0 ${sliderX}%)` }}
          >
            <DocumentPreviewStage
              layers={layers}
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              backgroundColor={backgroundColor}
              width={viewW}
              height={viewH}
            />
          </div>

          <div
            className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-[var(--text-primary)] shadow-[0_0_8px_rgba(255,255,255,0.55)]"
            style={{ left: `${sliderX}%` }}
          />

          <div
            className="absolute top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize"
            style={{ left: `${sliderX}%` }}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[var(--accent)] bg-[var(--text-primary)] shadow-xl">
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path
                  d="M5 9H13M5 9L3 7M5 9L3 11M13 9L15 7M13 9L15 11"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          <div className="absolute top-3 left-3 z-10 rounded-[var(--radius-sm)] bg-black/60 px-2 py-1 font-mono-ui text-[10px] font-bold tracking-wider text-[var(--text-muted)] backdrop-blur-sm select-none">
            BEFORE
          </div>
          <div className="absolute top-3 right-3 z-10 rounded-[var(--radius-sm)] bg-black/60 px-2 py-1 font-mono-ui text-[10px] font-bold tracking-wider text-[var(--accent)] backdrop-blur-sm select-none">
            AFTER
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] px-4 py-2 text-center text-[11px] text-[var(--text-muted)]">
          Drag the divider to compare original vs. edited. Click outside to close.
        </div>
      </div>
    </div>,
    document.body
  );
};
