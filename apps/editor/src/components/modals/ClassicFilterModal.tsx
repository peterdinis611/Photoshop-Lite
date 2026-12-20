import React, { useEffect, useMemo, useState } from 'react';
import { X, Filter } from 'pulsoicon-react';
import type { ClassicFilterKind } from '@photoshop-lite/editor-core';
import { useEditorStore } from '../../store/editorStore';
import type { ImageLayer, SmartFilter } from '../../types/editor';
import { notify } from '../../utils/notify';

type ParamDef = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
};

const FILTER_META: Record<
  ClassicFilterKind,
  { title: string; hint: string; params: ParamDef[] }
> = {
  gaussian: {
    title: 'Gaussian Blur',
    hint: 'Smooths detail with a soft radius.',
    params: [{ key: 'radius', label: 'Radius', min: 0.5, max: 40, step: 0.5, default: 2 }],
  },
  unsharp: {
    title: 'Unsharp Mask',
    hint: 'Sharpens by subtracting a blur.',
    params: [
      { key: 'amount', label: 'Amount', min: 10, max: 500, step: 5, default: 80 },
      { key: 'radius', label: 'Radius', min: 0.3, max: 12, step: 0.1, default: 1.2 },
      { key: 'threshold', label: 'Threshold', min: 0, max: 40, step: 1, default: 0 },
    ],
  },
  noise: {
    title: 'Add Noise',
    hint: 'Monochromatic grain.',
    params: [{ key: 'amount', label: 'Amount', min: 1, max: 100, step: 1, default: 12 }],
  },
  sharpen: {
    title: 'Sharpen',
    hint: '3×3 convolution blend.',
    params: [{ key: 'amount', label: 'Amount', min: 5, max: 100, step: 1, default: 40 }],
  },
  highPass: {
    title: 'High Pass',
    hint: 'Edge detail on grey (great for soft-light sharpen).',
    params: [{ key: 'radius', label: 'Radius', min: 0.5, max: 40, step: 0.5, default: 3 }],
  },
  motionBlur: {
    title: 'Motion Blur',
    hint: 'Directional streak.',
    params: [
      { key: 'distance', label: 'Distance', min: 2, max: 80, step: 1, default: 14 },
      { key: 'angle', label: 'Angle', min: 0, max: 180, step: 1, default: 0 },
    ],
  },
  radialBlur: {
    title: 'Radial Blur',
    hint: 'Spin blur around the center.',
    params: [{ key: 'amount', label: 'Amount', min: 5, max: 100, step: 1, default: 35 }],
  },
  median: {
    title: 'Median',
    hint: 'Speck / dust reduction.',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 3, step: 1, default: 1 }],
  },
  emboss: {
    title: 'Emboss',
    hint: 'Relief / bevel look.',
    params: [
      { key: 'amount', label: 'Amount', min: 10, max: 100, step: 1, default: 80 },
      { key: 'angle', label: 'Angle', min: 0, max: 360, step: 1, default: 135 },
    ],
  },
  mosaic: {
    title: 'Mosaic',
    hint: 'Pixelate into average-color cells.',
    params: [{ key: 'size', label: 'Cell', min: 2, max: 64, step: 1, default: 8 }],
  },
  twirl: {
    title: 'Twirl',
    hint: 'Rotate pixels around the center.',
    params: [
      { key: 'amount', label: 'Angle', min: -360, max: 360, step: 1, default: 90 },
      { key: 'radius', label: 'Radius', min: 10, max: 100, step: 1, default: 80 },
    ],
  },
  wave: {
    title: 'Wave',
    hint: 'Sine displacement.',
    params: [
      { key: 'amplitude', label: 'Amplitude', min: 1, max: 40, step: 0.5, default: 8 },
      { key: 'wavelength', label: 'Wavelength', min: 4, max: 80, step: 1, default: 24 },
      { key: 'angle', label: 'Angle', min: 0, max: 180, step: 1, default: 0 },
    ],
  },
  pinch: {
    title: 'Pinch / Spherize',
    hint: 'Positive pinches toward center; negative bulges.',
    params: [{ key: 'amount', label: 'Amount', min: -100, max: 100, step: 1, default: 40 }],
  },
  oilPaint: {
    title: 'Oil Paint',
    hint: 'Neighborhood mode — painterly flats.',
    params: [
      { key: 'radius', label: 'Radius', min: 1, max: 6, step: 1, default: 3 },
      { key: 'levels', label: 'Levels', min: 4, max: 32, step: 1, default: 16 },
    ],
  },
  findEdges: {
    title: 'Find Edges',
    hint: 'Sobel magnitude, inverted so edges read as ink.',
    params: [{ key: 'amount', label: 'Amount', min: 10, max: 100, step: 1, default: 100 }],
  },
};

function defaultsFor(kind: ClassicFilterKind): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of FILTER_META[kind].params) out[p.key] = p.default;
  return out;
}

export const ClassicFilterModal: React.FC = () => {
  const modal = useEditorStore((s) => s.classicFilterModal);
  const close = useEditorStore((s) => s.closeClassicFilterModal);
  const bakeClassicFilterOnSelected = useEditorStore((s) => s.bakeClassicFilterOnSelected);
  const layers = useEditorStore((s) => s.layers);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const updateLayer = useEditorStore((s) => s.updateLayer);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const rebakeSmartFilters = useEditorStore((s) => s.rebakeSmartFilters);
  const aiBusy = useEditorStore((s) => s.aiStatus.isProcessing);

  const kind = modal.kind;
  const layer = layers.find((l) => l.id === selectedLayerId);

  const existing = useMemo(() => {
    if (!modal.editSmartFilterId || !layer || layer.type !== 'image') return null;
    return (layer.smartFilters || []).find((f) => f.id === modal.editSmartFilterId) || null;
  }, [layer, modal.editSmartFilterId]);

  const [params, setParams] = useState<Record<string, number>>({});
  const [opacity, setOpacity] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!modal.open || !kind) return;
    if (existing?.params) {
      setParams({ ...defaultsFor(kind), ...existing.params });
      setOpacity(existing.opacity ?? 1);
    } else {
      setParams(defaultsFor(kind));
      setOpacity(1);
    }
  }, [modal.open, kind, existing]);

  if (!modal.open || !kind) return null;

  const meta = FILTER_META[kind];
  const canApply = layer?.type === 'image';

  const apply = async () => {
    if (!canApply || !layer || layer.type !== 'image') {
      notify.error('Select an image layer');
      return;
    }
    setBusy(true);
    try {
      if (modal.editSmartFilterId) {
        commitHistory('Edit Smart Filter');
        const next: SmartFilter[] = (layer.smartFilters || []).map((f) =>
          f.id === modal.editSmartFilterId
            ? { ...f, params: { ...params }, opacity }
            : f
        );
        updateLayer(layer.id, { smartFilters: next } as Partial<ImageLayer>);
        await rebakeSmartFilters(layer.id);
        notify.success('Smart filter updated');
      } else {
        await bakeClassicFilterOnSelected(kind, params);
        // If it landed as smart filter, patch opacity on the last entry
        const after = useEditorStore.getState().layers.find((l) => l.id === layer.id);
        if (after?.type === 'image' && after.smartObject && (after.smartFilters || []).length) {
          const stack = [...(after.smartFilters || [])];
          const last = stack[stack.length - 1];
          if (last && last.kind === kind && opacity < 1) {
            stack[stack.length - 1] = { ...last, opacity };
            updateLayer(after.id, { smartFilters: stack } as Partial<ImageLayer>);
            await rebakeSmartFilters(after.id);
          }
        }
        notify.success(`${meta.title} applied`);
      }
      close();
    } catch (e) {
      notify.error(e instanceof Error ? e.message : 'Filter failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4">
      <div
        role="dialog"
        aria-labelledby="filter-title"
        className="w-full max-w-sm rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2
            id="filter-title"
            className="font-display text-sm font-bold text-[var(--text-primary)] flex items-center gap-2"
          >
            <Filter size={14} className="text-[var(--accent-hot)]" />
            {meta.title}
          </h2>
          <button
            type="button"
            onClick={close}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-col gap-3 p-4 text-xs text-[var(--text-muted)]">
          <p className="text-[11px] text-[var(--text-faint)]">{meta.hint}</p>
          {meta.params.map((p) => (
            <label key={p.key} className="flex items-center justify-between gap-3">
              <span>{p.label}</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={params[p.key] ?? p.default}
                  onChange={(e) =>
                    setParams((prev) => ({ ...prev, [p.key]: Number(e.target.value) }))
                  }
                  className="w-28 cursor-pointer"
                />
                <span className="font-mono-ui w-10 text-right">
                  {Number(params[p.key] ?? p.default).toFixed(p.step < 1 ? 1 : 0)}
                </span>
              </div>
            </label>
          ))}
          {(layer?.type === 'image' && layer.smartObject) || modal.editSmartFilterId ? (
            <label className="flex items-center justify-between gap-3 pt-1 border-t border-[var(--border-subtle)]">
              <span>Opacity</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-28 cursor-pointer"
                />
                <span className="font-mono-ui w-10 text-right">{Math.round(opacity * 100)}%</span>
              </div>
            </label>
          ) : null}
          {!canApply && (
            <p className="text-[11px] text-[var(--danger,#c45)]">Select an image layer first.</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-4 py-3">
          <button
            type="button"
            onClick={close}
            className="rounded border border-[var(--border-subtle)] px-3 py-1.5 text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canApply || busy || aiBusy}
            onClick={() => void apply()}
            className="rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[#1a1208] disabled:opacity-40 cursor-pointer"
          >
            {busy || aiBusy ? 'Working…' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
};
