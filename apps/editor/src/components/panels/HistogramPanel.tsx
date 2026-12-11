import React, { useEffect, useMemo, useRef, useState } from 'react';
import { computeHistogram, type HistogramChannels } from '@photoshop-lite/editor-core';
import { exportDocumentToDataUrl } from '@photoshop-lite/editor-konva';
import type { ImageLayer, SelectionShape } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { loadImageElement } from '../../store/helpers';

type Scope = 'layer' | 'selection';
type Channel = 'rgb' | 'r' | 'g' | 'b' | 'l';

const CLIP_WARN = 0.01; // 1 %

/** Doc-space rect → mask canvas (white = inside) for the sampled region. */
async function buildRegionMask(
  sel: SelectionShape,
  docRect: { x: number; y: number; width: number; height: number },
  out: { w: number; h: number },
  doc: { w: number; h: number }
): Promise<string | undefined> {
  const hasShape = !!sel.softMaskSrc || (sel.path && sel.path.length >= 6) || sel.mode === 'ellipse';
  if (!hasShape) return undefined;
  const c = document.createElement('canvas');
  c.width = out.w;
  c.height = out.h;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, out.w, out.h);
  const kx = out.w / docRect.width;
  const ky = out.h / docRect.height;
  if (sel.softMaskSrc) {
    const img = await loadImageElement(sel.softMaskSrc);
    const mx = img.naturalWidth / doc.w;
    const my = img.naturalHeight / doc.h;
    ctx.drawImage(
      img,
      docRect.x * mx,
      docRect.y * my,
      docRect.width * mx,
      docRect.height * my,
      0,
      0,
      out.w,
      out.h
    );
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    if (sel.path && sel.path.length >= 6) {
      for (let i = 0; i < sel.path.length; i += 2) {
        const px = (sel.path[i] - docRect.x) * kx;
        const py = (sel.path[i + 1] - docRect.y) * ky;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      ctx.ellipse(
        (sel.x + sel.width / 2 - docRect.x) * kx,
        (sel.y + sel.height / 2 - docRect.y) * ky,
        (sel.width / 2) * kx,
        (sel.height / 2) * ky,
        0,
        0,
        Math.PI * 2
      );
    }
    ctx.fill();
  }
  return c.toDataURL('image/png');
}

async function sampleHistogram(opts: {
  layer: ImageLayer | null;
  scope: Scope;
  selection: SelectionShape | null;
  doc: { w: number; h: number; bg: string };
}): Promise<HistogramChannels> {
  const { layer, scope, selection, doc } = opts;
  let src: string;
  // Layer origin + displayed size in doc space (composite = whole document at origin)
  let origin = { x: 0, y: 0 };
  let shown = { w: doc.w, h: doc.h };
  if (layer) {
    src = layer.src;
    origin = { x: layer.x, y: layer.y };
    shown = { w: layer.width * Math.abs(layer.scaleX || 1), h: layer.height * Math.abs(layer.scaleY || 1) };
  } else {
    src = await exportDocumentToDataUrl({
      format: 'png',
      quality: 1,
      scale: Math.min(1, 1600 / Math.max(doc.w, doc.h)),
      transparentBackground: doc.bg === 'transparent',
      backgroundColor: doc.bg === 'transparent' ? 'transparent' : doc.bg,
      canvasWidth: doc.w,
      canvasHeight: doc.h,
    });
  }

  if (scope !== 'selection' || !selection) return computeHistogram(src);

  const img = await loadImageElement(src);
  const kx = img.naturalWidth / shown.w;
  const ky = img.naturalHeight / shown.h;
  // Selection ∩ layer, in doc space
  const x0 = Math.max(selection.x, origin.x);
  const y0 = Math.max(selection.y, origin.y);
  const x1 = Math.min(selection.x + selection.width, origin.x + shown.w);
  const y1 = Math.min(selection.y + selection.height, origin.y + shown.h);
  if (x1 - x0 < 1 || y1 - y0 < 1) return computeHistogram(src, { region: { x: 0, y: 0, width: 0, height: 0 } });
  const region = {
    x: (x0 - origin.x) * kx,
    y: (y0 - origin.y) * ky,
    width: (x1 - x0) * kx,
    height: (y1 - y0) * ky,
  };
  const softMaskSrc = await buildRegionMask(
    selection,
    { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    { w: Math.max(1, Math.ceil(region.width)), h: Math.max(1, Math.ceil(region.height)) },
    { w: doc.w, h: doc.h }
  );
  return computeHistogram(src, { region, softMaskSrc });
}

const CHANNEL_STYLE: Record<Exclude<Channel, 'rgb'>, string> = {
  r: 'rgba(239,68,68,0.85)',
  g: 'rgba(52,211,153,0.85)',
  b: 'rgba(96,165,250,0.85)',
  l: 'rgba(236,232,225,0.85)',
};

function drawHistogram(canvas: HTMLCanvasElement, h: HistogramChannels, channel: Channel) {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 256;
  const H = canvas.clientHeight || 110;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  // Quarter-tone gridlines
  ctx.strokeStyle = 'rgba(236,232,225,0.07)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo((W / 4) * i + 0.5, 0);
    ctx.lineTo((W / 4) * i + 0.5, H);
    ctx.stroke();
  }

  const series: Array<[Uint32Array, string]> =
    channel === 'rgb'
      ? [
          [h.r, CHANNEL_STYLE.r],
          [h.g, CHANNEL_STYLE.g],
          [h.b, CHANNEL_STYLE.b],
        ]
      : [[channel === 'l' ? h.lum : h[channel], CHANNEL_STYLE[channel]]];

  // Scale to the 99.5th-percentile bar so clipped spikes don't flatten the curve
  const all = series.flatMap(([d]) => Array.from(d)).sort((a, b) => a - b);
  const peak = Math.max(1, all[Math.floor(all.length * 0.995)] || all[all.length - 1] || 1);

  ctx.globalCompositeOperation = channel === 'rgb' ? 'lighter' : 'source-over';
  const bw = W / 256;
  for (const [data, color] of series) {
    ctx.fillStyle = color;
    for (let i = 0; i < 256; i++) {
      const bh = Math.min(1, data[i] / peak) * (H - 2);
      if (bh > 0) ctx.fillRect(i * bw, H - bh, Math.max(1, bw), bh);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

const ClipReadout: React.FC<{ label: string; value: number; swatch: string }> = ({
  label,
  value,
  swatch,
}) => {
  const warn = value > CLIP_WARN;
  return (
    <div
      className={`flex flex-1 items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] border font-mono-ui ${
        warn
          ? 'border-[var(--danger)]/60 bg-[var(--danger)]/10 text-[var(--danger)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
      }`}
      data-warn={warn ? 'true' : 'false'}
    >
      <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
        <span className="w-2 h-2 border border-[var(--border-strong)]" style={{ background: swatch }} />
        {label}
      </span>
      <span className="text-[12px] font-semibold tabular-nums">{(value * 100).toFixed(2)}%</span>
    </div>
  );
};

export const HistogramPanel: React.FC = () => {
  const layers = useEditorStore((s) => s.layers);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const marqueeSelection = useEditorStore((s) => s.marqueeSelection);
  const canvasWidth = useEditorStore((s) => s.canvasWidth);
  const canvasHeight = useEditorStore((s) => s.canvasHeight);
  const backgroundColor = useEditorStore((s) => s.backgroundColor);

  const [scope, setScope] = useState<Scope>('layer');
  const [channel, setChannel] = useState<Channel>('rgb');
  const [hist, setHist] = useState<HistogramChannels | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const selected = layers.find((l) => l.id === selectedLayerId);
  const imageLayer = selected?.type === 'image' ? selected : null;
  const sourceKey = imageLayer
    ? `${imageLayer.id}:${imageLayer.src.length}:${imageLayer.src.slice(-24)}:${imageLayer.x},${imageLayer.y},${imageLayer.width},${imageLayer.height},${imageLayer.scaleX},${imageLayer.scaleY}`
    : `composite:${layers.length}:${layers.map((l) => `${l.id}${l.visible ? 1 : 0}${l.opacity}`).join('|')}`;
  const selKey =
    scope === 'selection' && marqueeSelection
      ? `${marqueeSelection.x},${marqueeSelection.y},${marqueeSelection.width},${marqueeSelection.height},${marqueeSelection.softMaskSrc?.length ?? 0},${marqueeSelection.path?.length ?? 0}`
      : '';

  useEffect(() => {
    if (layers.length === 0) {
      setHist(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      try {
        const h = await sampleHistogram({
          layer: imageLayer,
          scope,
          selection: marqueeSelection,
          doc: { w: canvasWidth, h: canvasHeight, bg: backgroundColor },
        });
        if (!cancelled) {
          setHist(h);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Histogram failed');
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // sourceKey / selKey capture every relevant input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey, selKey, scope, canvasWidth, canvasHeight, backgroundColor, layers.length]);

  useEffect(() => {
    if (canvasRef.current && hist) drawHistogram(canvasRef.current, hist, channel);
  }, [hist, channel]);

  const sourceLabel = useMemo(
    () => (imageLayer ? imageLayer.name : 'Composite'),
    [imageLayer]
  );
  const needsSelection = scope === 'selection' && !marqueeSelection;

  return (
    <div className="flex flex-col gap-3 p-3 text-xs text-[var(--text-muted)] select-none animate-panel-in">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-ui text-[10px] uppercase tracking-[0.16em] text-[var(--text-faint)] truncate">
          {sourceLabel}
          {busy && <span className="ml-2 text-[var(--accent-hot)] animate-pulse">sampling…</span>}
        </span>
        <div className="flex bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-0.5 gap-0.5">
          {(['layer', 'selection'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              aria-pressed={scope === s}
              className={`px-2 py-0.5 rounded-[3px] text-[10px] font-semibold uppercase tracking-wider cursor-pointer ${
                scope === s
                  ? 'bg-[var(--accent)] text-[#1a1208]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="relative border border-[var(--border-strong)] bg-[var(--bg-app)] rounded-[var(--radius-sm)] overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block w-full h-[112px]"
          role="img"
          aria-label={`Histogram, ${channel.toUpperCase()}`}
          data-testid="histogram-canvas"
        />
        {/* Tonal ruler */}
        <div
          className="h-2 border-t border-[var(--border-subtle)]"
          style={{ background: 'linear-gradient(90deg,#000,#fff)' }}
          aria-hidden
        />
        {!hist && (
          <div className="absolute inset-0 flex items-center justify-center text-[var(--text-faint)] text-[11px]">
            {layers.length === 0 ? 'Open an image to read tones' : 'Sampling…'}
          </div>
        )}
        {needsSelection && hist && (
          <div className="absolute inset-x-0 top-0 px-2 py-1 bg-[var(--bg-app)]/85 text-[10px] font-mono-ui uppercase tracking-wider text-[var(--accent-hot)]">
            No selection — showing whole {imageLayer ? 'layer' : 'document'}
          </div>
        )}
      </div>

      <div className="flex gap-1" role="group" aria-label="Channel">
        {(['rgb', 'r', 'g', 'b', 'l'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setChannel(c)}
            aria-pressed={channel === c}
            className={`flex-1 py-1 rounded-[var(--radius-sm)] border font-mono-ui text-[10px] uppercase cursor-pointer ${
              channel === c
                ? 'bg-[var(--accent-dim)] border-[var(--accent)]/60 text-[var(--accent-hot)]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {c === 'l' ? 'Lum' : c}
          </button>
        ))}
      </div>

      <div className="flex gap-2" data-testid="histogram-clipping">
        <ClipReadout label="Shadows" value={hist?.shadowClip ?? 0} swatch="#000" />
        <ClipReadout label="Highlights" value={hist?.highlightClip ?? 0} swatch="#fff" />
      </div>

      <div className="flex justify-between font-mono-ui text-[10px] text-[var(--text-faint)]">
        <span>{hist ? `${hist.pixels.toLocaleString()} px sampled` : '—'}</span>
        <span>Clip ≤5 / ≥250 · warn &gt;1%</span>
      </div>
      {error && <p className="text-[var(--danger)] text-[11px]">{error}</p>}
    </div>
  );
};
