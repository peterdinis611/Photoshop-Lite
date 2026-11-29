import React from 'react';
import { Filter, Eye, EyeOff, Trash2, ChevronUp, ChevronDown, Sliders } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';
import type { ImageLayer, SmartFilter } from '../../types/editor';

export const SmartFiltersSection: React.FC = () => {
  const layers = useEditorStore((s) => s.layers);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const updateLayer = useEditorStore((s) => s.updateLayer);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const rebakeSmartFilters = useEditorStore((s) => s.rebakeSmartFilters);
  const openClassicFilterModal = useEditorStore((s) => s.openClassicFilterModal);

  const layer = layers.find((l) => l.id === selectedLayerId);
  if (!layer || layer.type !== 'image' || !layer.smartObject) return null;

  const filters = layer.smartFilters || [];

  const patch = (next: SmartFilter[]) => {
    commitHistory('Smart Filters');
    updateLayer(layer.id, { smartFilters: next } as Partial<ImageLayer>);
    void rebakeSmartFilters(layer.id);
  };

  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= filters.length) return;
    const next = [...filters];
    const tmp = next[index];
    next[index] = next[j];
    next[j] = tmp;
    patch(next);
  };

  return (
    <div className="border-t border-[var(--border-subtle)] p-2.5 flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">
        <Filter size={11} className="text-[var(--accent-hot)]" />
        Smart Filters
      </div>
      {filters.length === 0 ? (
        <p className="text-[10px] text-[var(--text-faint)]">
          Filter → Classic opens a dialog; on smart objects the stack stays editable.
        </p>
      ) : (
        filters.map((f, index) => (
          <div
            key={f.id}
            className="flex flex-col gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px]"
          >
            <div className="flex items-center gap-1">
              <span className="flex-1 truncate text-[var(--text-muted)] font-medium">{f.kind}</span>
              <button
                type="button"
                title="Edit parameters"
                className="p-0.5 cursor-pointer text-[var(--text-faint)] hover:text-[var(--accent-hot)]"
                onClick={() => openClassicFilterModal(f.kind, f.id)}
              >
                <Sliders size={12} />
              </button>
              <button
                type="button"
                title="Move up"
                disabled={index === 0}
                className="p-0.5 cursor-pointer text-[var(--text-faint)] hover:text-[var(--text-primary)] disabled:opacity-30"
                onClick={() => move(index, -1)}
              >
                <ChevronUp size={12} />
              </button>
              <button
                type="button"
                title="Move down"
                disabled={index === filters.length - 1}
                className="p-0.5 cursor-pointer text-[var(--text-faint)] hover:text-[var(--text-primary)] disabled:opacity-30"
                onClick={() => move(index, 1)}
              >
                <ChevronDown size={12} />
              </button>
              <button
                type="button"
                title={f.enabled ? 'Disable' : 'Enable'}
                className="p-0.5 cursor-pointer text-[var(--text-faint)] hover:text-[var(--text-primary)]"
                onClick={() =>
                  patch(
                    filters.map((x) =>
                      x.id === f.id ? { ...x, enabled: !x.enabled } : x
                    )
                  )
                }
              >
                {f.enabled ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
              <button
                type="button"
                title="Remove"
                className="p-0.5 cursor-pointer text-[var(--text-faint)] hover:text-[var(--danger,#c45)]"
                onClick={() => patch(filters.filter((x) => x.id !== f.id))}
              >
                <Trash2 size={12} />
              </button>
            </div>
            <label className="flex items-center gap-2 text-[10px] text-[var(--text-faint)]">
              <span className="w-12">Opacity</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={f.opacity ?? 1}
                className="flex-1 cursor-pointer"
                onChange={(e) => {
                  const opacity = Number(e.target.value);
                  // Live preview without history spam
                  updateLayer(layer.id, {
                    smartFilters: filters.map((x) =>
                      x.id === f.id ? { ...x, opacity } : x
                    ),
                  } as Partial<ImageLayer>);
                }}
                onPointerUp={(e) => {
                  const opacity = Number((e.target as HTMLInputElement).value);
                  patch(
                    filters.map((x) => (x.id === f.id ? { ...x, opacity } : x))
                  );
                }}
              />
              <span className="font-mono-ui w-8 text-right">
                {Math.round((f.opacity ?? 1) * 100)}%
              </span>
            </label>
          </div>
        ))
      )}
    </div>
  );
};
