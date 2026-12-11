import React, { useState } from 'react';
import { Play, Square, Film } from 'pulsoicon-react';
import type { VideoLayer } from '../../types/editor';
import { useEditorStore } from '../../store/editorStore';
import { recordTrimmedWebm } from '../../utils/videoLayer';
import { downloadBlob } from '../../utils/exportExtended';
import { notify } from '../../utils/notify';

const fmt = (t: number) => `${t.toFixed(2)}s`;

/** Trim / scrub / play controls for a video layer (shown in the Style panel). */
export const VideoControls: React.FC<{ layer: VideoLayer }> = ({ layer }) => {
  const updateLayer = useEditorStore((s) => s.updateLayer);
  const [busy, setBusy] = useState<number | null>(null);
  const dur = Math.max(0.01, layer.duration);

  return (
    <div className="flex flex-col gap-2.5">
      <span className="font-semibold text-[var(--text-faint)] uppercase tracking-wider text-[10px] flex items-center gap-1.5">
        <Film size={11} /> Video
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => updateLayer(layer.id, { playing: !layer.playing })}
          className="flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
        >
          {layer.playing ? <Square size={11} /> : <Play size={11} />}
          {layer.playing ? 'Pause' : 'Play'}
        </button>
        <label className="flex items-center gap-1 ml-auto cursor-pointer">
          <input
            type="checkbox"
            checked={!layer.muted}
            onChange={(e) => updateLayer(layer.id, { muted: !e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Audio
        </label>
      </div>
      {(
        [
          ['Scrub', 'currentTime', layer.currentTime, layer.trimStart, layer.trimEnd],
          ['Trim in', 'trimStart', layer.trimStart, 0, layer.trimEnd],
          ['Trim out', 'trimEnd', layer.trimEnd, layer.trimStart, dur],
        ] as const
      ).map(([label, key, value, min, max]) => (
        <div key={key} className="flex items-center justify-between gap-2">
          <span className="w-14 shrink-0">{label}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={0.01}
            value={value}
            disabled={layer.playing && key === 'currentTime'}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (key === 'currentTime') updateLayer(layer.id, { currentTime: v, playing: false });
              else {
                const patch: Partial<VideoLayer> = { [key]: v };
                if (key === 'trimStart') patch.currentTime = Math.max(layer.currentTime, v);
                if (key === 'trimEnd') patch.currentTime = Math.min(layer.currentTime, v);
                updateLayer(layer.id, patch);
              }
            }}
            className="flex-1 cursor-pointer"
          />
          <span className="w-12 text-right font-mono-ui text-[var(--text-primary)]">{fmt(value)}</span>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="text-[10px] text-[var(--accent-hot)] hover:underline cursor-pointer"
          onClick={() => {
            useEditorStore
              .getState()
              .addImageLayer(
                layer.posterSrc ?? '',
                `${layer.name} frame`,
                layer.width,
                layer.height
              );
          }}
          disabled={!layer.posterSrc}
        >
          Bake frame → image layer
        </button>
        <button
          type="button"
          disabled={busy !== null}
          className="text-[10px] text-[var(--accent-hot)] hover:underline cursor-pointer ml-auto disabled:opacity-40"
          onClick={async () => {
            setBusy(0);
            try {
              updateLayer(layer.id, { playing: false });
              const blob = await recordTrimmedWebm(layer.src, layer.trimStart, layer.trimEnd, (p) =>
                setBusy(Math.round(p * 100))
              );
              if (!blob) notify.error('WebM capture is not supported in this browser');
              else {
                downloadBlob(blob, `${layer.name.replace(/\s+/g, '-')}-trim.webm`);
                notify.success('Trimmed WebM exported (source frames, no effects)');
              }
            } catch (e) {
              notify.error('Video export failed', e instanceof Error ? e.message : undefined);
            } finally {
              setBusy(null);
            }
          }}
        >
          {busy === null ? 'Export trimmed WebM' : `Recording… ${busy}%`}
        </button>
      </div>
    </div>
  );
};
