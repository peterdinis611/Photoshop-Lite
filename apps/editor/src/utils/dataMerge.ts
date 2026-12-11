import { exportDocumentToDataUrl } from '@photoshop-lite/editor-konva';
import type { DocumentVariable, EditorLayer } from '../types/editor';
import { useEditorStore } from '../store/editorStore';
import { resolveTextVariables } from '../store/helpers';
import { safeFileStem, zipDataUrls } from './exportArtboards';

export { resolveTextVariables };

/** RFC-4180-ish CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.length > 0) || row.length > 1) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.length > 0) || row.length > 1) rows.push(row);
  return rows;
}

/** CSV with a header row → array of `{ header: value }` records. */
export function csvToRecords(text: string): { keys: string[]; rows: Record<string, string>[] } {
  const grid = parseCsv(text);
  if (grid.length === 0) return { keys: [], rows: [] };
  const keys = grid[0].map((k) => k.trim()).filter(Boolean);
  const rows = grid.slice(1).map((cells) => {
    const rec: Record<string, string> = {};
    keys.forEach((k, i) => {
      rec[k] = cells[i] ?? '';
    });
    return rec;
  });
  return { keys, rows };
}

/** `{{tokens}}` found in text layers (unique, in order). */
export function findTextTokens(layers: EditorLayer[]): string[] {
  const out = new Set<string>();
  for (const l of layers) {
    if (l.type !== 'text') continue;
    for (const m of l.text.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) out.add(m[1]);
  }
  return [...out];
}

const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/**
 * Temporarily swap `{{key}}` tokens in text layers for `vars`, run `fn` (e.g. export),
 * then restore the original layers.
 */
export async function withResolvedVariables<T>(
  vars: Array<Pick<DocumentVariable, 'key' | 'value'>>,
  fn: () => Promise<T>
): Promise<T> {
  const store = useEditorStore;
  const original = store.getState().layers;
  const hasTokens = original.some((l) => l.type === 'text' && l.text.includes('{{'));
  if (!hasTokens || vars.length === 0) return fn();
  store.setState({
    layers: original.map((l) =>
      l.type === 'text' ? { ...l, text: resolveTextVariables(l.text, vars) } : l
    ),
  });
  try {
    await nextPaint();
    return await fn();
  } finally {
    store.setState({ layers: original });
    await nextPaint();
  }
}

/** One PNG per CSV row (document variables underneath, row values on top), zipped. */
export async function batchExportRows(opts: {
  rows: Record<string, string>[];
  baseVariables: DocumentVariable[];
  nameKey?: string;
  onProgress?: (done: number, total: number) => void;
}): Promise<Blob> {
  const { rows, baseVariables, nameKey, onProgress } = opts;
  if (rows.length === 0) throw new Error('CSV has no data rows');
  const files: Record<string, string> = {};
  const used = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const merged = new Map(baseVariables.map((v) => [v.key, v.value]));
    for (const [k, v] of Object.entries(row)) merged.set(k, v);
    const vars = [...merged].map(([key, value]) => ({ key, value }));
    const { canvasWidth, canvasHeight, backgroundColor } = useEditorStore.getState();
    const dataUrl = await withResolvedVariables(vars, () =>
      exportDocumentToDataUrl({
        format: 'png',
        quality: 1,
        scale: 1,
        transparentBackground: backgroundColor === 'transparent',
        backgroundColor: backgroundColor === 'transparent' ? 'transparent' : backgroundColor,
        canvasWidth,
        canvasHeight,
      })
    );
    let stem = safeFileStem(row[nameKey ?? Object.keys(row)[0]] || `row-${i + 1}`);
    while (used.has(stem)) stem += `-${i + 1}`;
    used.add(stem);
    files[`${String(i + 1).padStart(3, '0')}-${stem}.png`] = dataUrl;
    onProgress?.(i + 1, rows.length);
  }
  return zipDataUrls(files);
}
