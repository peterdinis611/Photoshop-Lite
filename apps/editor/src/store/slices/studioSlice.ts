import type { StateCreator } from 'zustand';
import type { EditorStore } from '../types';
import type { BrandKit, DocumentVariable, TextLayer } from '../../types/editor';
import { makeId, getSelectedIds } from '../helpers';

export type SoftProofMode = 'none' | 'srgb' | 'display-p3';

const BRAND_STORAGE_KEY = 'px_brand_kit_v1';

function emptyBrandKit(): BrandKit {
  return {
    id: makeId('brand'),
    name: 'Brand kit',
    palettes: [['#d4923a', '#e8a54b', '#1f2128', '#ece8e1']],
    typeStyles: [],
    logos: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadBrandKit(): BrandKit | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(BRAND_STORAGE_KEY) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BrandKit;
    return parsed && Array.isArray(parsed.palettes) ? parsed : null;
  } catch {
    return null;
  }
}

function persistBrandKit(kit: BrandKit | null) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (kit) localStorage.setItem(BRAND_STORAGE_KEY, JSON.stringify(kit));
    else localStorage.removeItem(BRAND_STORAGE_KEY);
  } catch {
    /* quota / private mode */
  }
}

export interface StudioSlice {
  // — Soft proof
  softProof: SoftProofMode;
  setSoftProof: (mode: SoftProofMode) => void;

  // — Pixel-align transforms
  pixelAlignTransforms: boolean;
  setPixelAlignTransforms: (on: boolean) => void;

  // — Document variables (data merge)
  variables: DocumentVariable[];
  addVariable: (key?: string, value?: string) => string;
  updateVariable: (id: string, updates: Partial<Omit<DocumentVariable, 'id'>>) => void;
  removeVariable: (id: string) => void;
  setVariables: (vars: DocumentVariable[]) => void;

  // — Brand kit
  brandKit: BrandKit | null;
  setBrandKit: (kit: BrandKit | null) => void;
  updateBrandKit: (updates: Partial<Omit<BrandKit, 'id' | 'updatedAt'>>) => void;
  addBrandPalette: (colors?: string[]) => void;
  removeBrandPalette: (index: number) => void;
  setBrandPaletteColor: (paletteIndex: number, colorIndex: number, color: string) => void;
  addBrandTypeStyleFromSelection: (name?: string) => void;
  removeBrandTypeStyle: (id: string) => void;
  applyBrandTypeStyle: (styleId: string) => void;
  addBrandLogo: (name: string, src: string) => void;
  removeBrandLogo: (id: string) => void;
  placeBrandLogo: (id: string, asSmartObject?: boolean) => void;
}

export const createStudioSlice: StateCreator<EditorStore, [], [], StudioSlice> = (set, get) => {
  const touchKit = (mutate: (kit: BrandKit) => BrandKit) => {
    const current = get().brandKit ?? emptyBrandKit();
    const next = { ...mutate(current), updatedAt: new Date().toISOString() };
    persistBrandKit(next);
    set({ brandKit: next });
  };

  return {
    softProof: 'none',
    setSoftProof: (mode) => set({ softProof: mode }),

    pixelAlignTransforms: true,
    setPixelAlignTransforms: (on) => set({ pixelAlignTransforms: on }),

    variables: [],
    addVariable: (key, value) => {
      const id = makeId('var');
      const n = get().variables.length + 1;
      set((s) => ({
        variables: [...s.variables, { id, key: key ?? `var${n}`, value: value ?? '' }],
      }));
      return id;
    },
    updateVariable: (id, updates) =>
      set((s) => ({
        variables: s.variables.map((v) => (v.id === id ? { ...v, ...updates } : v)),
      })),
    removeVariable: (id) => set((s) => ({ variables: s.variables.filter((v) => v.id !== id) })),
    setVariables: (variables) => set({ variables }),

    brandKit: loadBrandKit(),
    setBrandKit: (kit) => {
      persistBrandKit(kit);
      set({ brandKit: kit });
    },
    updateBrandKit: (updates) => touchKit((k) => ({ ...k, ...updates })),
    addBrandPalette: (colors) =>
      touchKit((k) => ({
        ...k,
        palettes: [...k.palettes, colors ?? ['#d4923a', '#1f2128', '#ece8e1']],
      })),
    removeBrandPalette: (index) =>
      touchKit((k) => ({ ...k, palettes: k.palettes.filter((_, i) => i !== index) })),
    setBrandPaletteColor: (pi, ci, color) =>
      touchKit((k) => ({
        ...k,
        palettes: k.palettes.map((p, i) => (i === pi ? p.map((c, j) => (j === ci ? color : c)) : p)),
      })),
    addBrandTypeStyleFromSelection: (name) => {
      const layer = get().layers.find((l) => l.id === get().selectedLayerId);
      if (!layer || layer.type !== 'text') return;
      touchKit((k) => ({
        ...k,
        typeStyles: [
          ...k.typeStyles,
          {
            id: makeId('ts'),
            name: name || `${layer.fontFamily} ${layer.fontSize}`,
            fontFamily: layer.fontFamily,
            fontSize: layer.fontSize,
            fill: layer.fill,
            fontStyle: layer.fontStyle,
          },
        ],
      }));
    },
    removeBrandTypeStyle: (id) =>
      touchKit((k) => ({ ...k, typeStyles: k.typeStyles.filter((t) => t.id !== id) })),
    applyBrandTypeStyle: (styleId) => {
      const style = get().brandKit?.typeStyles.find((t) => t.id === styleId);
      if (!style) return;
      const ids = getSelectedIds(get());
      const targets = get().layers.filter((l): l is TextLayer => ids.includes(l.id) && l.type === 'text');
      if (!targets.length) return;
      get().commitHistory(`Apply type style ${style.name}`);
      for (const t of targets) {
        get().updateLayer(t.id, {
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          fill: style.fill,
          ...(style.fontStyle ? { fontStyle: style.fontStyle } : {}),
        } as Partial<TextLayer>);
      }
    },
    addBrandLogo: (name, src) =>
      touchKit((k) => ({ ...k, logos: [...k.logos, { id: makeId('logo'), name, src }] })),
    removeBrandLogo: (id) =>
      touchKit((k) => ({ ...k, logos: k.logos.filter((l) => l.id !== id) })),
    placeBrandLogo: (id, asSmartObject = true) => {
      const logo = get().brandKit?.logos.find((l) => l.id === id);
      if (!logo) return;
      const img = new Image();
      img.onload = () => {
        get().addImageLayer(logo.src, logo.name, img.naturalWidth, img.naturalHeight);
        if (asSmartObject) get().convertSelectedToSmartObject();
      };
      img.src = logo.src;
    },
  };
};
