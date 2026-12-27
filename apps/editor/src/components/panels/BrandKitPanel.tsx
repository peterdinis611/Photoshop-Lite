import React, { useRef } from 'react';
import { Plus, Trash2 } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';
import { getSelectedIds } from '../../store/helpers';
import { notify } from '../../utils/notify';
import { ColorSwatch } from '../ui/color-swatch';

const btn =
  'flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-hot)] text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const heading =
  'font-semibold text-[var(--text-faint)] uppercase tracking-wider text-[10px] flex items-center justify-between';

export const BrandKitPanel: React.FC = () => {
  const brandKit = useEditorStore((s) => s.brandKit);
  const updateBrandKit = useEditorStore((s) => s.updateBrandKit);
  const addBrandPalette = useEditorStore((s) => s.addBrandPalette);
  const removeBrandPalette = useEditorStore((s) => s.removeBrandPalette);
  const setBrandPaletteColor = useEditorStore((s) => s.setBrandPaletteColor);
  const addBrandTypeStyleFromSelection = useEditorStore((s) => s.addBrandTypeStyleFromSelection);
  const removeBrandTypeStyle = useEditorStore((s) => s.removeBrandTypeStyle);
  const applyBrandTypeStyle = useEditorStore((s) => s.applyBrandTypeStyle);
  const addBrandLogo = useEditorStore((s) => s.addBrandLogo);
  const removeBrandLogo = useEditorStore((s) => s.removeBrandLogo);
  const placeBrandLogo = useEditorStore((s) => s.placeBrandLogo);
  const updateBrushSettings = useEditorStore((s) => s.updateBrushSettings);
  const updateLayer = useEditorStore((s) => s.updateLayer);
  const commitHistory = useEditorStore((s) => s.commitHistory);
  const layers = useEditorStore((s) => s.layers);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const selectedLayerIds = useEditorStore((s) => s.selectedLayerIds);
  const logoInput = useRef<HTMLInputElement>(null);

  const selectedIds = getSelectedIds({ layers, selectedLayerId, selectedLayerIds });
  const textTargets = layers.filter((l) => selectedIds.includes(l.id) && l.type === 'text');
  const selectedText = layers.find((l) => l.id === selectedLayerId && l.type === 'text');

  const applyColor = (color: string, mode: 'brush' | 'text') => {
    if (mode === 'brush') {
      updateBrushSettings({ color });
      return;
    }
    if (textTargets.length === 0) {
      notify.error('Select a text layer first');
      return;
    }
    commitHistory('Brand color → text');
    for (const t of textTargets) updateLayer(t.id, { fill: color } as never);
  };

  const addLogo = (file: File | undefined) => {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => addBrandLogo(file.name.replace(/\.[^.]+$/, ''), String(r.result));
    r.readAsDataURL(file);
  };

  if (!brandKit) {
    return (
      <div className="flex flex-col items-center gap-3 p-6 text-center text-xs text-[var(--text-faint)] animate-panel-in">
        <div className="w-10 h-10 border border-[var(--accent)]/50 bg-[var(--accent-dim)] flex items-center justify-center font-display font-bold text-[var(--accent-hot)]">
          B
        </div>
        <p className="font-medium text-[var(--text-muted)]">No brand kit</p>
        <p className="max-w-[210px]">Palettes, type styles and logos — saved locally and inside project files.</p>
        <button type="button" className={btn} onClick={() => updateBrandKit({})}>
          <Plus size={11} /> Create brand kit
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-3 text-xs text-[var(--text-muted)] select-none animate-panel-in">
      <input
        value={brandKit.name}
        onChange={(e) => updateBrandKit({ name: e.target.value })}
        aria-label="Brand kit name"
        className="bg-transparent border-b border-[var(--border-strong)] focus:border-[var(--accent)] outline-none font-display font-bold text-[13px] text-[var(--text-primary)] pb-1"
      />

      <section className="flex flex-col gap-2">
        <div className={heading}>
          <span>Palettes</span>
          <button type="button" className="text-[var(--accent-hot)] cursor-pointer" onClick={() => addBrandPalette()}>
            + add
          </button>
        </div>
        {brandKit.palettes.map((palette, pi) => (
          <div key={pi} className="flex items-center gap-1.5">
            <div className="flex flex-1 gap-1 flex-wrap">
              {palette.map((color, ci) => (
                <div key={ci} className="relative group">
                  <button
                    type="button"
                    title={`${color} — click: brush · ⇧-click: text fill`}
                    onClick={(e) => applyColor(color, e.shiftKey ? 'text' : 'brush')}
                    className="w-7 h-7 border border-[var(--border-strong)] hover:border-[var(--accent-hot)] cursor-pointer"
                    style={{ background: color }}
                    aria-label={`Swatch ${color}`}
                  />
                  <ColorSwatch
                    value={color}
                    onChange={(hex) => setBrandPaletteColor(pi, ci, hex)}
                    title="Edit swatch"
                    label="Edit swatch"
                    side="left"
                    className="absolute -top-1 -right-1 h-3 w-3 border border-[var(--border-strong)] opacity-0 group-hover:opacity-100"
                  />
                </div>
              ))}
            </div>
            <button
              type="button"
              className="p-1 text-[var(--text-faint)] hover:text-[var(--danger)] cursor-pointer"
              onClick={() => removeBrandPalette(pi)}
              title="Remove palette"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <button
            type="button"
            className={btn}
            disabled={textTargets.length === 0}
            onClick={() => {
              const c = useEditorStore.getState().brushSettings.color;
              applyColor(c, 'text');
            }}
          >
            Brush color → text
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-2 pt-2 border-t border-[var(--border-subtle)]">
        <div className={heading}>
          <span>Type styles</span>
          <button
            type="button"
            className="text-[var(--accent-hot)] cursor-pointer disabled:opacity-40"
            disabled={!selectedText}
            onClick={() => addBrandTypeStyleFromSelection()}
            title="Save the selected text layer as a style"
          >
            + from selection
          </button>
        </div>
        {brandKit.typeStyles.length === 0 && (
          <p className="text-[11px] text-[var(--text-faint)]">Select a text layer, then save its look.</p>
        )}
        {brandKit.typeStyles.map((t) => (
          <div
            key={t.id}
            className="flex items-center gap-2 px-2 py-1.5 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] rounded-[var(--radius-sm)]"
          >
            <button
              type="button"
              disabled={textTargets.length === 0}
              onClick={() => applyBrandTypeStyle(t.id)}
              className="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              title={textTargets.length ? 'Apply to selected text' : 'Select a text layer to apply'}
            >
              <span
                className="block truncate text-[14px] leading-tight"
                style={{ fontFamily: t.fontFamily, color: t.fill, fontStyle: t.fontStyle?.includes('italic') ? 'italic' : undefined, fontWeight: t.fontStyle?.includes('bold') ? 700 : undefined }}
              >
                {t.name}
              </span>
              <span className="font-mono-ui text-[9px] text-[var(--text-faint)]">
                {t.fontFamily} · {t.fontSize}px
              </span>
            </button>
            <button
              type="button"
              className="p-1 text-[var(--text-faint)] hover:text-[var(--danger)] cursor-pointer"
              onClick={() => removeBrandTypeStyle(t.id)}
              title="Remove style"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2 pt-2 border-t border-[var(--border-subtle)]">
        <div className={heading}>
          <span>Logos</span>
          <button type="button" className="text-[var(--accent-hot)] cursor-pointer" onClick={() => logoInput.current?.click()}>
            + upload
          </button>
        </div>
        <input
          ref={logoInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            addLogo(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div className="grid grid-cols-3 gap-2">
          {brandKit.logos.map((logo) => (
            <div key={logo.id} className="relative group border border-[var(--border-subtle)] bg-[var(--bg-app)]">
              <button
                type="button"
                onClick={() => placeBrandLogo(logo.id, true)}
                className="block w-full aspect-square p-1.5 cursor-pointer"
                title={`Place “${logo.name}” as smart object`}
              >
                <img src={logo.src} alt={logo.name} className="w-full h-full object-contain" draggable={false} />
              </button>
              <button
                type="button"
                onClick={() => removeBrandLogo(logo.id)}
                className="absolute top-0.5 right-0.5 p-0.5 bg-[var(--bg-panel)]/90 text-[var(--text-faint)] hover:text-[var(--danger)] opacity-0 group-hover:opacity-100 cursor-pointer"
                title="Remove logo"
              >
                <Trash2 size={10} />
              </button>
            </div>
          ))}
        </div>
        {brandKit.logos.length === 0 && (
          <p className="text-[11px] text-[var(--text-faint)]">PNG / SVG logos place as smart objects.</p>
        )}
      </section>
    </div>
  );
};
