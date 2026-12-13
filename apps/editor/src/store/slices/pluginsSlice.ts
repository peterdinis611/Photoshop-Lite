import type { StateCreator } from 'zustand';
import type { EditorStore } from '../types';
import { makeId } from '../helpers';
import { notify } from '../../utils/notify';
import {
  runPluginInSandbox,
  type PluginHostHandlers,
  type PluginPublicState,
} from '../../utils/pluginSandbox';

export type EditorPlugin = {
  id: string;
  name: string;
  /** User-authored script body — receives sandboxed `api` */
  source: string;
};

export interface PluginsSlice {
  plugins: EditorPlugin[];
  registerPlugin: (name: string, source: string) => EditorPlugin;
  deletePlugin: (id: string) => void;
  runPlugin: (id: string) => Promise<void>;
  runPluginSource: (source: string, name?: string) => Promise<void>;
}

function toPublicState(store: EditorStore): PluginPublicState {
  return {
    canvasWidth: store.canvasWidth,
    canvasHeight: store.canvasHeight,
    backgroundColor: store.backgroundColor,
    selectedLayerId: store.selectedLayerId,
    selectedLayerIds: store.selectedLayerIds ?? (store.selectedLayerId ? [store.selectedLayerId] : []),
    activeTool: store.activeTool,
    projectTitle: store.projectTitle,
    zoom: store.zoom,
    layers: store.layers.map((l) => ({
      id: l.id,
      type: l.type,
      name: l.name,
      visible: l.visible,
      locked: l.locked,
      opacity: l.opacity,
      x: 'x' in l ? Number((l as { x: number }).x) : undefined,
      y: 'y' in l ? Number((l as { y: number }).y) : undefined,
      width: 'width' in l ? Number((l as { width: number }).width) : undefined,
      height: 'height' in l ? Number((l as { height: number }).height) : undefined,
    })),
  };
}

function buildHostHandlers(get: () => EditorStore): PluginHostHandlers {
  return {
    getPublicState: () => toPublicState(get()),
    notifySuccess: (title, detail) => notify.success(title, detail),
    notifyError: (title, detail) => notify.error(title, detail),
    selectLayer: (id) => get().selectLayer(id),
    updateLayer: (id, patch) => get().updateLayer(id, patch as never),
    commitHistory: (label) => get().commitHistory(label),
    duplicateLayer: (id) => {
      get().duplicateLayer(id);
    },
    addAdjustmentLayer: (kind) => {
      get().addAdjustmentLayer(kind as Parameters<EditorStore['addAdjustmentLayer']>[0]);
    },
    setActiveTool: (tool) => {
      get().setActiveTool(tool as Parameters<EditorStore['setActiveTool']>[0]);
    },
    exportOpen: () => get().setExportModalOpen(true),
  };
}

export const createPluginsSlice: StateCreator<EditorStore, [], [], PluginsSlice> = (
  set,
  get
) => ({
  plugins: [],

  registerPlugin: (name, source) => {
    const plugin: EditorPlugin = {
      id: makeId('plugin'),
      name: name.trim() || `Plugin ${get().plugins.length + 1}`,
      source,
    };
    set((s) => ({ plugins: [...s.plugins, plugin] }));
    return plugin;
  },

  deletePlugin: (id) => set((s) => ({ plugins: s.plugins.filter((p) => p.id !== id) })),

  runPlugin: async (id) => {
    const plugin = get().plugins.find((p) => p.id === id);
    if (!plugin) return;
    await get().runPluginSource(plugin.source, plugin.name);
  },

  runPluginSource: async (source, name = 'Script') => {
    try {
      await runPluginInSandbox(source, buildHostHandlers(get));
      notify.success(`${name} finished`);
    } catch (err) {
      notify.error(`${name} failed`, err instanceof Error ? err.message : 'Script error');
      throw err;
    }
  },
});
