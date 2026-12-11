import React from 'react';
import { Layers2, Plus, Trash2, Eye } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';

export const LayerCompsPanel: React.FC = () => {
  const layerComps = useEditorStore((s) => s.layerComps);
  const activeLayerCompId = useEditorStore((s) => s.activeLayerCompId);
  const saveLayerComp = useEditorStore((s) => s.saveLayerComp);
  const applyLayerComp = useEditorStore((s) => s.applyLayerComp);
  const deleteLayerComp = useEditorStore((s) => s.deleteLayerComp);
  const layerCount = useEditorStore((s) => s.layers.length);

  return (
    <div className="flex flex-col h-full bg-[var(--bg-panel)] select-none text-xs animate-panel-in">
      <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-toolbar)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-display font-bold text-[var(--text-primary)] text-[12px]">
          <Layers2 size={14} className="text-[var(--accent-hot)]" />
          <span>Layer Comps</span>
        </div>
        <button
          type="button"
          data-testid="comps-save"
          disabled={layerCount === 0}
          onClick={() => saveLayerComp()}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50 font-medium text-[11px] cursor-pointer"
        >
          <Plus size={10} /> Snapshot
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {layerComps.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-36 text-[var(--text-faint)] text-center px-4">
            Snapshot saves visibility, opacity and position of every layer. Apply to flip between layouts.
          </div>
        ) : (
          layerComps.map((comp) => (
            <div
              key={comp.id}
              data-testid={`comp-${comp.id}`}
              className={`p-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2 ${
                activeLayerCompId === comp.id ? 'border-[var(--accent)]/60' : ''
              }`}
            >
              <div className="min-w-0 flex flex-col">
                <span className="truncate font-medium text-[11px] text-[var(--text-primary)]">
                  {comp.name}
                </span>
                <span className="text-[9px] font-mono-ui uppercase tracking-wide text-[var(--text-faint)]">
                  {comp.layers.length} layers
                </span>
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button type="button" title="Apply comp" onClick={() => applyLayerComp(comp.id)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:bg-[var(--bg-app)] disabled:opacity-30 cursor-pointer">
                  <Eye size={12} />
                </button>
                <button type="button" title="Delete comp" onClick={() => deleteLayerComp(comp.id)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-faint)] hover:text-[var(--danger)] hover:bg-[var(--bg-app)] cursor-pointer">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-2 border-t border-[var(--border-subtle)] text-[10px] text-[var(--text-faint)] font-mono-ui text-center">
        {layerComps.length} {layerComps.length === 1 ? 'comp' : 'comps'}
      </div>
    </div>
  );
};
