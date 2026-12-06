import {
  applySmudgeStrokeToImage,
  mixColorFromHex,
} from '@photoshop-lite/editor-core';
import { runThrottled } from './async';
import { renderCursorRing } from './cursorRing';
import type { Point, ToolContext, ToolHandler } from './types';

type SmudgeArgs = { from: Point; to: Point; mixer: boolean };

function makeSmudge(ctx: ToolContext) {
  return async ({ from, to, mixer }: SmudgeArgs) => {
    const imageLayer = ctx.getSelectedImageLayer();
    if (!imageLayer) return;
    const { brushSettings: brush, updateLayer, commitHistory } = ctx.getStore();
    if (!ctx.session.smudgeStrokeStarted) {
      commitHistory(mixer ? 'Mixer Brush' : 'Smudge');
      ctx.session.smudgeStrokeStarted = true;
    }
    // Re-read layer src after prior stamps
    const fresh = ctx.getSelectedImageLayer();
    if (!fresh) return;
    const newSrc = await applySmudgeStrokeToImage(
      fresh.src,
      fresh.x,
      fresh.y,
      from.x,
      from.y,
      to.x,
      to.y,
      {
        radius: brush.size / 2,
        strength: brush.opacity,
        hardness: brush.hardness,
        mix: mixer ? brush.mixAmount ?? 0.35 : 0,
        mixColor: mixer ? mixColorFromHex(brush.color) : undefined,
      }
    );
    updateLayer(fresh.id, { src: newSrc });
  };
}

const stamp = (ctx: ToolContext, from: Point, to: Point, mixer: boolean) =>
  runThrottled(ctx.session, mixer ? 'mixer' : 'smudge', 40, makeSmudge(ctx), {
    from,
    to,
    mixer,
  });

export const smudgeTool: ToolHandler = {
  id: ['smudge', 'mixer'],

  onPointerDown: ({ point }, ctx) => {
    ctx.session.smudging = true;
    ctx.session.smudgeLast = point;
    ctx.session.smudgeStrokeStarted = false;
  },

  onPointerMove: ({ point }, ctx) => {
    if (!ctx.session.smudging || !ctx.session.smudgeLast) return;
    const from = ctx.session.smudgeLast;
    ctx.session.smudgeLast = point;
    stamp(ctx, from, point, ctx.tool === 'mixer');
  },

  onPointerUp: (_e, ctx) => {
    ctx.session.smudging = false;
    ctx.session.smudgeLast = null;
    ctx.session.smudgeStrokeStarted = false;
  },

  renderOverlay: renderCursorRing,
};
