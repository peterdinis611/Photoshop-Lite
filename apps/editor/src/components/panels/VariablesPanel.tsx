import React, { useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Download } from 'pulsoicon-react';
import { useEditorStore } from '../../store/editorStore';
import { batchExportRows, csvToRecords, findTextTokens } from '../../utils/dataMerge';
import { downloadBlob } from '../../utils/exportExtended';
import { notify } from '../../utils/notify';

const btn =
  'flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent-hot)] text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const input =
  'bg-[var(--bg-app)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] px-1.5 py-1 text-[var(--text-primary)] outline-none focus:border-[var(--accent)] font-mono-ui min-w-0';

export const VariablesPanel: React.FC = () => {
  const variables = useEditorStore((s) => s.variables);
  const addVariable = useEditorStore((s) => s.addVariable);
  const updateVariable = useEditorStore((s) => s.updateVariable);
  const removeVariable = useEditorStore((s) => s.removeVariable);
  const setVariables = useEditorStore((s) => s.setVariables);
  const layers = useEditorStore((s) => s.layers);
  const projectTitle = useEditorStore((s) => s.projectTitle);

  const csvRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<{ keys: string[]; rows: Record<string, string>[]; name: string } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const tokens = useMemo(() => findTextTokens(layers), [layers]);
  const defined = new Set(variables.map((v) => v.key));
  const missing = tokens.filter((t) => !defined.has(t));

  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = csvToRecords(await file.text());
      if (parsed.keys.length === 0) throw new Error('First row must list the variable names');
      setCsv({ ...parsed, name: file.name });
      // Seed document variables from the first data row (keeps ids of existing keys)
      const first = parsed.rows[0] ?? {};
      const byKey = new Map(variables.map((v) => [v.key, v]));
      setVariables([
        ...variables.filter((v) => !parsed.keys.includes(v.key)),
        ...parsed.keys.map((k) => ({
          id: byKey.get(k)?.id ?? `var_${Date.now()}_${k}`,
          key: k,
          value: first[k] ?? '',
        })),
      ]);
      notify.success(`${parsed.rows.length} rows · ${parsed.keys.length} variables`);
    } catch (e) {
      notify.error('CSV import failed', e instanceof Error ? e.message : undefined);
    }
  };

  const runBatch = async () => {
    if (!csv) return;
    setProgress({ done: 0, total: csv.rows.length });
    try {
      const blob = await batchExportRows({
        rows: csv.rows,
        baseVariables: variables,
        nameKey: csv.keys[0],
        onProgress: (done, total) => setProgress({ done, total }),
      });
      downloadBlob(blob, `${(projectTitle || 'batch').replace(/\s+/g, '-')}-merge.zip`);
      notify.success('Batch exported', `${csv.rows.length} PNGs`);
    } catch (e) {
      notify.error('Batch export failed', e instanceof Error ? e.message : undefined);
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-3 text-xs text-[var(--text-muted)] select-none animate-panel-in">
      <p className="text-[11px] text-[var(--text-faint)] leading-snug">
        Use <code className="font-mono-ui text-[var(--accent-hot)]">{'{{name}}'}</code> in any text
        layer. Values are stamped in on export and batch merge; the canvas keeps the tokens.
      </p>

      <div className="flex flex-col gap-1.5">
        {variables.length === 0 && (
          <div className="px-2 py-3 border border-dashed border-[var(--border-strong)] rounded-[var(--radius-sm)] text-center text-[var(--text-faint)]">
            No variables yet
          </div>
        )}
        {variables.map((v) => (
          <div key={v.id} className="flex items-center gap-1.5">
            <input
              className={`${input} w-24`}
              value={v.key}
              placeholder="key"
              aria-label="Variable key"
              onChange={(e) => updateVariable(v.id, { key: e.target.value.replace(/[^\w.-]/g, '') })}
            />
            <input
              className={`${input} flex-1`}
              value={v.value}
              placeholder="value"
              aria-label={`Value for ${v.key}`}
              onChange={(e) => updateVariable(v.id, { value: e.target.value })}
            />
            <button
              type="button"
              onClick={() => removeVariable(v.id)}
              className="p-1 text-[var(--text-faint)] hover:text-[var(--danger)] cursor-pointer"
              title="Remove variable"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => addVariable()}>
          <Plus size={11} /> Variable
        </button>
        <button type="button" className={btn} onClick={() => csvRef.current?.click()}>
          Import CSV…
        </button>
        <input
          ref={csvRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            void importCsv(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {tokens.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="font-mono-ui text-[10px] uppercase tracking-wider text-[var(--text-faint)]">
            Tokens in document
          </span>
          <div className="flex flex-wrap gap-1">
            {tokens.map((t) => {
              const ok = defined.has(t);
              return (
                <button
                  key={t}
                  type="button"
                  disabled={ok}
                  onClick={() => addVariable(t, '')}
                  title={ok ? 'Defined' : 'Click to define'}
                  className={`px-1.5 py-0.5 rounded-[3px] border font-mono-ui text-[10px] ${
                    ok
                      ? 'border-[var(--success)]/40 text-[var(--success)]'
                      : 'border-[var(--danger)]/50 text-[var(--danger)] cursor-pointer hover:bg-[var(--danger)]/10'
                  }`}
                >
                  {`{{${t}}}`}
                </button>
              );
            })}
          </div>
          {missing.length > 0 && (
            <span className="text-[10px] text-[var(--danger)]">
              {missing.length} undefined — will export as literal tokens
            </span>
          )}
        </div>
      )}

      {csv && (
        <div className="flex flex-col gap-2 p-2 border border-[var(--border-strong)] rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between font-mono-ui text-[10px] uppercase tracking-wider">
            <span className="text-[var(--accent-hot)] truncate">{csv.name}</span>
            <span className="text-[var(--text-faint)]">{csv.rows.length} rows</span>
          </div>
          <div className="max-h-24 overflow-auto font-mono-ui text-[10px] text-[var(--text-faint)]">
            {csv.rows.slice(0, 5).map((r, i) => (
              <div key={i} className="truncate">
                {i + 1}. {csv.keys.map((k) => r[k]).join(' · ')}
              </div>
            ))}
            {csv.rows.length > 5 && <div>…</div>}
          </div>
          <button type="button" className={btn} disabled={!!progress} onClick={() => void runBatch()}>
            <Download size={11} />
            {progress ? `Exporting ${progress.done}/${progress.total}…` : 'Batch export (ZIP)'}
          </button>
        </div>
      )}
    </div>
  );
};
