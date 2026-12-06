import type { StateCreator } from 'zustand';
import type { EditorStore } from '../types';
import { makeId } from '../helpers';
import { notify } from '../../utils/notify';

export type EditorPlugin = {
  id: string;
  name: string;
  /** User-authored script body — receives `api` */
  source: string;
};

export interface PluginsSlice {
  plugins: EditorPlugin[];
  registerPlugin: (name: string, source: string) => EditorPlugin;
  deletePlugin: (id: string) => void;
  runPlugin: (id: string) => Promise<void>;
  runPluginSource: (source: string, name?: string) => Promise<void>;
}

function buildPluginApi(get: () => EditorStore) {
  return {
    getState: () => get(),
    notify: {
      success: (title: string, detail?: string) => notify.success(title, detail),
      error: (title: string, detail?: string) => notify.error(title, detail),
    },
    selectLayer: (id: string) => get().selectLayer(id),
    updateLayer: (id: string, patch: Record<string, unknown>) =>
      get().updateLayer(id, patch as never),
    commitHistory: (label: string) => get().commitHistory(label),
    duplicateLayer: (id: string) => get().duplicateLayer(id),
    addAdjustmentLayer: (kind: Parameters<EditorStore['addAdjustmentLayer']>[0]) =>
      get().addAdjustmentLayer(kind),
    setActiveTool: (tool: Parameters<EditorStore['setActiveTool']>[0]) =>
      get().setActiveTool(tool),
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
    const api = buildPluginApi(get);
    try {
      // AsyncFunction so scripts can await store AI helpers if exposed later
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
        ...args: string[]
      ) => (...a: unknown[]) => Promise<unknown>;
      const fn = new AsyncFunction('api', `"use strict";\n${source}`);
      await fn(api);
      notify.success(`${name} finished`);
    } catch (err) {
      notify.error(
        `${name} failed`,
        err instanceof Error ? err.message : 'Script error'
      );
      throw err;
    }
  },
});
