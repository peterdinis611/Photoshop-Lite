import { describe, expect, it, vi } from 'vitest';
import { captureDocumentCanvas, captureNodeCanvas } from './captureDocument';

function fakeNode(id: string, visible = true) {
  return {
    id: () => id,
    isVisible: () => visible,
    toCanvas: vi.fn(() => ({ width: 8, height: 8 }) as HTMLCanvasElement),
  };
}

describe('captureDocument', () => {
  it('returns null when the content layer is missing', () => {
    const stage = {
      findOne: () => undefined,
      batchDraw: vi.fn(),
    };
    expect(captureDocumentCanvas(stage as never, { width: 10, height: 10 })).toBeNull();
  });

  it('strips pan/zoom, snapshots, then restores the live transform', () => {
    const canvas = { width: 20, height: 10 } as HTMLCanvasElement;
    const content = {
      x: vi.fn(() => 40),
      y: vi.fn(() => 12),
      scaleX: vi.fn(() => 2),
      scaleY: vi.fn(() => 2),
      position: vi.fn(),
      scale: vi.fn(),
      batchDraw: vi.fn(),
      toCanvas: vi.fn(() => canvas),
    };
    const ui = { visible: vi.fn((next?: boolean) => (next === undefined ? true : next)) };
    const guides = { visible: vi.fn((next?: boolean) => (next === undefined ? true : next)) };
    const stage = {
      findOne: (id: string) => {
        if (id === '#export-content') return content;
        if (id === '#export-ui') return ui;
        if (id === '#export-guides') return guides;
        return undefined;
      },
      batchDraw: vi.fn(),
    };

    expect(captureDocumentCanvas(stage as never, { width: 100, height: 50, pixelRatio: 0.5 })).toBe(
      canvas
    );
    expect(content.position).toHaveBeenCalledWith({ x: 0, y: 0 });
    expect(content.scale).toHaveBeenCalledWith({ x: 1, y: 1 });
    expect(content.toCanvas).toHaveBeenCalledWith({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
      pixelRatio: 0.5,
    });
    expect(content.position).toHaveBeenLastCalledWith({ x: 40, y: 12 });
    expect(content.scale).toHaveBeenLastCalledWith({ x: 2, y: 2 });
    expect(ui.visible).toHaveBeenCalledWith(false);
    expect(ui.visible).toHaveBeenLastCalledWith(true);
  });

  it('skips hidden nodes for thumbnails', () => {
    const hidden = fakeNode('layer-a', false);
    const stage = { findOne: () => hidden };
    expect(captureNodeCanvas(stage as never, 'layer-a')).toBeNull();
    expect(hidden.toCanvas).not.toHaveBeenCalled();
  });

  it('caps thumbnail pixel ratio to the max edge', () => {
    const node = {
      ...fakeNode('layer-b'),
      getClientRect: () => ({ x: 0, y: 0, width: 320, height: 160 }),
    };
    const stage = { findOne: () => node };
    captureNodeCanvas(stage as never, 'layer-b', 2, 64);
    expect(node.toCanvas).toHaveBeenCalledWith({ pixelRatio: 0.2 });
  });
});
