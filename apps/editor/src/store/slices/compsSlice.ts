import type { StateCreator } from 'zustand';
import type { EditorStore } from '../types';
import type { LayerComp, TimelineFrame } from '../../types/editor';
import { makeId } from '../helpers';

export interface CompsSlice {
  layerComps: LayerComp[];
  activeLayerCompId: string | null;
  timelineFrames: TimelineFrame[];
  timelinePlaying: boolean;
  saveLayerComp: (name?: string) => LayerComp;
  applyLayerComp: (id: string) => void;
  deleteLayerComp: (id: string) => void;
  captureTimelineFrame: (name?: string, durationMs?: number) => TimelineFrame;
  deleteTimelineFrame: (id: string) => void;
  updateTimelineFrame: (id: string, patch: Partial<TimelineFrame>) => void;
  setTimelinePlaying: (playing: boolean) => void;
  reorderTimelineFrames: (from: number, to: number) => void;
}

export const createCompsSlice: StateCreator<EditorStore, [], [], CompsSlice> = (set, get) => ({
  layerComps: [],
  activeLayerCompId: null,
  timelineFrames: [],
  timelinePlaying: false,

  saveLayerComp: (name) => {
    const { layers, layerComps } = get();
    const comp: LayerComp = {
      id: makeId('comp'),
      name: name?.trim() || `Comp ${layerComps.length + 1}`,
      createdAt: new Date().toISOString(),
      layers: layers.map((l) => ({
        id: l.id,
        visible: l.visible,
        opacity: l.opacity,
        x: l.x,
        y: l.y,
        scaleX: l.scaleX,
        scaleY: l.scaleY,
        rotation: l.rotation,
      })),
    };
    set({ layerComps: [...layerComps, comp], activeLayerCompId: comp.id });
    return comp;
  },

  applyLayerComp: (id) => {
    const comp = get().layerComps.find((c) => c.id === id);
    if (!comp) return;
    get().commitHistory(`Layer Comp · ${comp.name}`);
    for (const snap of comp.layers) {
      const layer = get().layers.find((l) => l.id === snap.id);
      if (!layer) continue;
      get().updateLayer(snap.id, {
        visible: snap.visible,
        opacity: snap.opacity,
        x: snap.x,
        y: snap.y,
        scaleX: snap.scaleX,
        scaleY: snap.scaleY,
        rotation: snap.rotation,
      });
    }
    set({ activeLayerCompId: id });
  },

  deleteLayerComp: (id) =>
    set((s) => ({
      layerComps: s.layerComps.filter((c) => c.id !== id),
      activeLayerCompId: s.activeLayerCompId === id ? null : s.activeLayerCompId,
    })),

  captureTimelineFrame: (name, durationMs = 400) => {
    const { layers, timelineFrames } = get();
    const frame: TimelineFrame = {
      id: makeId('frame'),
      name: name?.trim() || `Frame ${timelineFrames.length + 1}`,
      durationMs: Math.max(50, durationMs),
      visibleLayerIds: layers.filter((l) => l.visible).map((l) => l.id),
    };
    set({ timelineFrames: [...timelineFrames, frame] });
    return frame;
  },

  deleteTimelineFrame: (id) =>
    set((s) => ({ timelineFrames: s.timelineFrames.filter((f) => f.id !== id) })),

  updateTimelineFrame: (id, patch) =>
    set((s) => ({
      timelineFrames: s.timelineFrames.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    })),

  setTimelinePlaying: (playing) => set({ timelinePlaying: playing }),

  reorderTimelineFrames: (from, to) => {
    const frames = [...get().timelineFrames];
    if (from < 0 || to < 0 || from >= frames.length || to >= frames.length) return;
    const [item] = frames.splice(from, 1);
    frames.splice(to, 0, item);
    set({ timelineFrames: frames });
  },
});
