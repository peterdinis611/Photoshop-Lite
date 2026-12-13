import React, { useState } from 'react';
import { Puzzle, Plus, Play, Trash2 } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';

const STARTER = `// Sandboxed api (whitelist only — no keys, fetch, or localStorage)
// await api.getState() → public canvas snapshot
const state = await api.getState();
api.notify.success('Layers: ' + state.layers.length);`;

export const PluginsPanel: React.FC = () => {
  const plugins = useEditorStore((s) => s.plugins);
  const registerPlugin = useEditorStore((s) => s.registerPlugin);
  const deletePlugin = useEditorStore((s) => s.deletePlugin);
  const runPlugin = useEditorStore((s) => s.runPlugin);
  const runPluginSource = useEditorStore((s) => s.runPluginSource);
  const [name, setName] = useState('');
  const [source, setSource] = useState(STARTER);
  const [runningId, setRunningId] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>, id: string) => {
    setRunningId(id);
    try {
      await fn();
    } catch {
      /* surfaced via toast in the slice */
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[var(--bg-panel)] select-none text-xs animate-panel-in">
      <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-toolbar)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-display font-bold text-[var(--text-primary)] text-[12px]">
          <Puzzle size={14} className="text-[var(--accent-hot)]" />
          <span>Plugins</span>
        </div>
        <span className="text-[10px] font-mono-ui uppercase tracking-wide text-[var(--text-faint)]">
          scripts
        </span>
      </div>

      <div className="p-2 border-b border-[var(--border-subtle)] flex flex-col gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Plugin name"
          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
        />
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          rows={6}
          spellCheck={false}
          className="font-mono-ui rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-1 text-[10px] leading-snug text-[var(--text-primary)] resize-none"
        />
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={runningId !== null}
            onClick={() => void run(() => runPluginSource(source, name || 'Script'), 'draft')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50 font-medium text-[11px] cursor-pointer"
          >
            <Play size={10} /> Run once
          </button>
          <button
            type="button"
            onClick={() => {
              registerPlugin(name, source);
              setName('');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/50 font-medium text-[11px] cursor-pointer"
          >
            <Plus size={10} /> Save
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {plugins.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-24 text-[var(--text-faint)] text-center px-4">
            No saved plugins. Scripts run in a sandboxed iframe with a whitelist API.
          </div>
        ) : (
          plugins.map((p) => (
            <div key={p.id} className="p-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between gap-2">
              <span className="truncate font-medium text-[11px] text-[var(--text-primary)]">{p.name}</span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button type="button" title="Run" disabled={runningId !== null} onClick={() => void run(() => runPlugin(p.id), p.id)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:bg-[var(--bg-app)] disabled:opacity-30 cursor-pointer">
                  <Play size={12} />
                </button>
                <button type="button" title="Load into editor" onClick={() => { setName(p.name); setSource(p.source); }} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent-hot)] hover:bg-[var(--bg-app)] disabled:opacity-30 cursor-pointer">
                  <Plus size={12} />
                </button>
                <button type="button" title="Delete" onClick={() => deletePlugin(p.id)} className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-faint)] hover:text-[var(--danger)] hover:bg-[var(--bg-app)] cursor-pointer">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
