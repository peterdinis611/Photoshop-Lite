import React from 'react';
import { DEFAULT_BLEND_IF } from '@photoshop-lite/editor-core';
import type { EditorLayer } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';

type Quad = [number, number, number, number];
const LABELS = ['Black in', 'Black out', 'White in', 'White out'] as const;

/** Keep b0 ≤ b1 ≤ w0 ≤ w1 while one handle moves. */
function setQuad(q: Quad, i: number, v: number): Quad {
  const next = [...q] as Quad;
  next[i] = Math.max(0, Math.min(255, Math.round(v)));
  for (let k = i + 1; k < 4; k++) next[k] = Math.max(next[k], next[i]);
  for (let k = i - 1; k >= 0; k--) next[k] = Math.min(next[k], next[i]);
  return next;
}

const QuadSliders: React.FC<{
  title: string;
  value: Quad;
  onChange: (q: Quad) => void;
  accent?: string;
}> = ({ title, value, onChange, accent }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center gap-2">
      <span className="font-mono-ui text-[10px] uppercase tracking-wider text-[var(--text-faint)]">
        {title}
      </span>
      <div
        className="h-1.5 flex-1 rounded-full border border-[var(--border-subtle)]"
        style={{
          background: `linear-gradient(90deg, #000 0%, #000 ${(value[0] / 255) * 100}%, ${
            accent ?? '#d4923a'
          } ${(value[1] / 255) * 100}%, ${accent ?? '#d4923a'} ${(value[2] / 255) * 100}%, #fff ${
            (value[3] / 255) * 100
          }%, #fff 100%)`,
        }}
        aria-hidden
      />
    </div>
    {LABELS.map((label, i) => (
      <div key={label} className="flex items-center justify-between gap-2">
        <span className="w-16 shrink-0">{label}</span>
        <input
          type="range"
          min={0}
          max={255}
          value={value[i]}
          onChange={(e) => onChange(setQuad(value, i, Number(e.target.value)))}
          className="flex-1 cursor-pointer"
          aria-label={`${title} ${label}`}
        />
        <span className="w-8 text-right font-mono-ui text-[var(--text-primary)]">{value[i]}</span>
      </div>
    ))}
  </div>
);

/** Blend If luminance gating for the selected layer (this layer + optional underlying). */
export const BlendIfSection: React.FC<{ layer: EditorLayer }> = ({ layer }) => {
  const setLayerBlendIf = useEditorStore((s) => s.setLayerBlendIf);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const blendIf = layer.blendIf;
  const thisLayer = (blendIf?.thisLayer ?? DEFAULT_BLEND_IF.thisLayer) as Quad;
  const underlying = blendIf?.underlying as Quad | undefined;
  const supported = layer.type === 'image';

  return (
    <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-[var(--text-faint)] uppercase tracking-wider text-[10px]">
          Blend If
        </span>
        {blendIf && (
          <button
            type="button"
            className="text-[10px] text-[var(--accent-hot)] hover:underline cursor-pointer"
            onClick={() => {
              commitHistory('Reset Blend If');
              setLayerBlendIf(layer.id, undefined);
            }}
          >
            Reset
          </button>
        )}
      </div>
      {!supported ? (
        <p className="text-[11px] text-[var(--text-faint)]">Blend If bakes onto image layers.</p>
      ) : (
        <>
          <QuadSliders
            title="This layer"
            value={thisLayer}
            onChange={(q) => setLayerBlendIf(layer.id, { thisLayer: q, underlying })}
          />
          <label className="flex items-center justify-between cursor-pointer">
            <span>Underlying layer</span>
            <input
              type="checkbox"
              checked={!!underlying}
              onChange={(e) =>
                setLayerBlendIf(layer.id, {
                  thisLayer,
                  underlying: e.target.checked ? ([0, 0, 255, 255] as Quad) : undefined,
                })
              }
              className="accent-[var(--accent)]"
            />
          </label>
          {underlying && (
            <QuadSliders
              title="Underlying"
              accent="#2fd3c4"
              value={underlying}
              onChange={(q) => setLayerBlendIf(layer.id, { thisLayer, underlying: q })}
            />
          )}
          <p className="text-[10px] text-[var(--text-faint)]">
            Preview is baked on a short debounce from the layer directly below.
          </p>
        </>
      )}
    </div>
  );
};
