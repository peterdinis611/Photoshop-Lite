import { Circle, Line } from 'react-konva';
import type { ToolHandler } from './types';

function snap45(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const snap = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: x1 + Math.cos(snap) * dist, y: y1 + Math.sin(snap) * dist };
}

function readingFrom(x1: number, y1: number, x2: number, y2: number) {
  const width = x2 - x1;
  const height = y2 - y1;
  return {
    x1,
    y1,
    x2,
    y2,
    width,
    height,
    distance: Math.hypot(width, height),
    angle: (Math.atan2(height, width) * 180) / Math.PI,
  };
}

export const measureTool: ToolHandler = {
  id: 'measure',

  onPointerDown: ({ point }, ctx) => {
    ctx.session.measureStart = { x: point.x, y: point.y };
    ctx.session.measureEnd = { x: point.x, y: point.y };
    ctx.getStore().setMeasureReading(readingFrom(point.x, point.y, point.x, point.y));
  },

  onPointerMove: ({ point, shiftKey }, ctx) => {
    const start = ctx.session.measureStart;
    if (!start) return;
    const end = shiftKey ? snap45(start.x, start.y, point.x, point.y) : { x: point.x, y: point.y };
    ctx.session.measureEnd = end;
    ctx.getStore().setMeasureReading(readingFrom(start.x, start.y, end.x, end.y));
  },

  onPointerUp: (_e, ctx) => {
    const start = ctx.session.measureStart;
    const end = ctx.session.measureEnd;
    ctx.session.measureStart = null;
    if (start && end) {
      ctx.getStore().setMeasureReading(readingFrom(start.x, start.y, end.x, end.y));
    }
    ctx.session.measureEnd = end;
  },

  onDeactivate: (ctx) => {
    ctx.session.measureStart = null;
    ctx.session.measureEnd = null;
  },

  renderOverlay: (ctx) => {
    const reading = ctx.getStore().measureReading;
    const start =
      ctx.session.measureStart ?? (reading ? { x: reading.x1, y: reading.y1 } : null);
    const end = ctx.session.measureEnd ?? (reading ? { x: reading.x2, y: reading.y2 } : null);
    if (!start || !end) return null;
    const { zoom } = ctx.getView();
    const r = 3.5 / zoom;
    return (
      <>
        <Line
          points={[start.x, start.y, end.x, end.y]}
          stroke="#d4923a"
          strokeWidth={1.4 / zoom}
          listening={false}
        />
        <Circle x={start.x} y={start.y} radius={r} fill="#ece8e1" stroke="#d4923a" strokeWidth={1 / zoom} listening={false} />
        <Circle x={end.x} y={end.y} radius={r} fill="#d4923a" listening={false} />
      </>
    );
  },

  renderHud: (ctx) => {
    const m = ctx.getStore().measureReading;
    if (!m) {
      return (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-[var(--bg-panel)]/95 border border-[var(--border-subtle)] px-3 py-1.5 rounded-[var(--radius-sm)] z-40 text-[11px] text-[var(--text-muted)] font-mono-ui">
          Drag to measure · Shift snaps 45°
        </div>
      );
    }
    return (
      <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-[var(--bg-panel)]/95 border border-[var(--accent)]/40 px-3 py-1.5 rounded-[var(--radius-sm)] z-40 text-[11px] text-[var(--text-muted)] font-mono-ui flex gap-3 whitespace-nowrap">
        <span>
          D <span className="text-[var(--accent-hot)]">{m.distance.toFixed(1)}</span> px
        </span>
        <span>
          A <span className="text-[var(--accent-hot)]">{m.angle.toFixed(1)}°</span>
        </span>
        <span>
          W {m.width.toFixed(1)} · H {m.height.toFixed(1)}
        </span>
      </div>
    );
  },
};
