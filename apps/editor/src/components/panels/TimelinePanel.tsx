import React, { useEffect, useRef, useState } from 'react';
import { Timer, Plus, Trash2, Play, Square, ArrowUp, ArrowDown, Film } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';
import type { TimelineFrame } from '../../types/editor';
import { exportTimelineGif, exportTimelineWebM } from '../../utils/exportTimeline';
import { notify } from '../../utils/notify';

/** Show only the frame's layers (non-destructive toggle of `visible`). */
function applyFrame(frame: TimelineFrame) {
  const st = useEditorStore.getState();
  const ids = new Set(frame.visibleLayerIds);
  for (const l of st.layers) {
    const want = ids.has(l.id);
    if (l.visible !== want) st.updateLayer(l.id, { visible: want });
  }
}

export const TimelinePanel: React.FC = () => {
  const timelineFrames = useEditorStore((s) => s.timelineFrames);
  const timelinePlaying = useEditorStore((s) => s.timelinePlaying);
  const captureTimelineFrame = useEditorStore((s) => s.captureTimelineFrame);
  const deleteTimelineFrame = useEditorStore((s) => s.deleteTimelineFrame);
  const updateTimelineFrame = useEditorStore((s) => s.updateTimelineFrame);
  const setTimelinePlaying = useEditorStore((s) => s.setTimelinePlaying);
  const reorderTimelineFrames = useEditorStore((s) => s.reorderTimelineFrames);
  const layers = useEditorStore((s) => s.layers);
  const canvasWidth = useEditorStore((s) => s.canvasWidth);
  const canvasHeight = useEditorStore((s) => s.canvasHeight);
  const backgroundColor = useEditorStore((s) => s.backgroundColor);
  const projectTitle = useEditorStore((s) => s.projectTitle);
  const [exportBusy, setExportBusy] = useState(false);
  const indexRef = useRef(0);

  const runExport = async (kind: 'webm' | 'gif') => {
    if (timelineFrames.length === 0) return;
    setExportBusy(true);
    try {
      const base = {
        frames: timelineFrames,
        layers,
        canvasWidth,
        canvasHeight,
        backgroundColor,
        fileName: (projectTitle || 'timeline').replace(/[^\w-]+/g, '-'),
      };
      if (kind === 'webm') await exportTimelineWebM(base);
      else await exportTimelineGif(base);
      notify.success(kind === 'webm' ? 'WebM exported' : 'GIF exported');
    } catch (e) {
      notify.error(e instanceof Error ? e.message : 'Timeline export failed');
    } finally {
      setExportBusy(false);
    }
  };

  useEffect(() => {
    if (!timelinePlaying || timelineFrames.length === 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const frames = useEditorStore.getState().timelineFrames;
      if (frames.length === 0) return;
      const frame = frames[indexRef.current % frames.length];
      applyFrame(frame);
      indexRef.current = (indexRef.current + 1) % frames.length;
      timer = setTimeout(tick, frame.durationMs);
    };
    tick();
    return () => clearTimeout(timer);
  }, [timelinePlaying, timelineFrames.length]);

  const total = timelineFrames.reduce((n, f) => n + f.durationMs, 0);

  return (
    <div className="flex flex-col h-full bg-[var(--bg-panel)] select-none text-xs animate-panel-in">
      <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-toolbar)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-display font-bold text-[var(--text-primary)] text-[12px]">
          <Timer size={14} className="text-[var(--accent-hot)]" />
          <span>Timeline</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={timelineFrames.length === 0}
            onClick={() => setTimelinePlaying(!timelinePlaying)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50 font-medium text-[11px] cursor-pointer"
          >
            {timelinePlaying ? <Square size={10} fill="currentColor" /> : <Play size={10} />}
            {timelinePlaying ? 'Stop' : 'Play'}
          </button>
          <button
            type="button"
            data-testid="timeline-capture"
            onClick={() => captureTimelineFrame()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50 font-medium text-[11px] cursor-pointer"
          >
            <Plus size={10} /> Frame
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {timelineFrames.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-36 text-[var(--text-faint)] text-center px-4">
            Toggle layer visibility, then capture a frame. Play cycles the frames on canvas.
          </div>
        ) : (
          timelineFrames.map((frame, i) => (
            <div key={frame.id} className="p-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => applyFrame(frame)}
                className="min-w-0 flex flex-col text-left cursor-pointer"
                title="Show this frame"
              >
                <span className="truncate font-medium text-[11px] text-[var(--text-primary)]">
                  {frame.name}
                </span>
                <span className="text-[9px] font-mono-ui uppercase tracking-wide text-[var(--text-faint)]">
                  {frame.visibleLayerIds.length} layers
                </span>
              </button>
              <div className="flex items-center gap-0.5 shrink-0">
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={frame.durationMs}
                  onChange={(e) =>
                    updateTimelineFrame(frame.id, { durationMs: Math.max(50, Number(e.target.value) || 50) })
                  }
                  aria-label="Frame duration (ms)"
                  className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1 py-0.5 font-mono-ui text-[10px] text-[var(--text-primary)]"
                />
                <button type="button" title="Move up" disabled={i === 0} onClick={() => reorderTimelineFrames(i, i - 1)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:bg-[var(--bg-app)] disabled:opacity-30 cursor-pointer">
                  <ArrowUp size={11} />
                </button>
                <button type="button" title="Move down" disabled={i === timelineFrames.length - 1} onClick={() => reorderTimelineFrames(i, i + 1)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:bg-[var(--bg-app)] disabled:opacity-30 cursor-pointer">
                  <ArrowDown size={11} />
                </button>
                <button type="button" title="Delete frame" onClick={() => deleteTimelineFrame(frame.id)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-faint)] hover:text-[var(--danger)] hover:bg-[var(--bg-app)] cursor-pointer">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-2 border-t border-[var(--border-subtle)] flex flex-col gap-1.5">
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={exportBusy || timelineFrames.length === 0}
            onClick={() => void runExport('webm')}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:border-[var(--accent)]/40 disabled:opacity-40 cursor-pointer"
          >
            <Film size={11} /> WebM
          </button>
          <button
            type="button"
            disabled={exportBusy || timelineFrames.length === 0}
            onClick={() => void runExport('gif')}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:border-[var(--accent)]/40 disabled:opacity-40 cursor-pointer"
          >
            <Film size={11} /> GIF
          </button>
        </div>
        <p className="text-[10px] text-[var(--text-faint)] font-mono-ui text-center">
          {timelineFrames.length} frames · {(total / 1000).toFixed(2)}s
        </p>
      </div>
    </div>
  );
};
