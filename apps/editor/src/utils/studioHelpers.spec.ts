import { describe, expect, it } from 'vitest';
import { csvToRecords, parseCsv } from './dataMerge';
import { snapScaleToPixel, pixelAlignTransform } from './pixelAlign';
import { getSelectedIds, resolveTextVariables } from '../store/helpers';

describe('resolveTextVariables', () => {
  it('replaces known tokens and keeps unknown ones', () => {
    expect(
      resolveTextVariables('Hi {{ name }}, {{missing}}!', [{ key: 'name', value: 'Ada' }])
    ).toBe('Hi Ada, {{missing}}!');
  });
});

describe('csv', () => {
  it('parses quotes and headers', () => {
    expect(parseCsv('a,b\n"x,1","y ""q"""\n')).toEqual([
      ['a', 'b'],
      ['x,1', 'y "q"'],
    ]);
    expect(csvToRecords('name,city\nAda,London').rows[0]).toEqual({ name: 'Ada', city: 'London' });
  });
});

describe('pixelAlign', () => {
  it('snaps scale to whole-pixel visual size', () => {
    expect(snapScaleToPixel(100, 1.234) * 100).toBeCloseTo(123, 6);
    expect(snapScaleToPixel(100, -0.5)).toBeCloseTo(-0.5, 6);
  });
  it('keeps scale for rotated layers', () => {
    const r = pixelAlignTransform({ x: 1.4, y: 2.6, width: 10.2, height: 9.7, scaleX: 1.234, scaleY: 1, rotation: 33 });
    expect(r).toMatchObject({ x: 1, y: 3, width: 10, height: 10, scaleX: 1.234 });
  });
});

describe('getSelectedIds', () => {
  const layers = [{ id: 'a' }, { id: 'b' }] as never;
  it('falls back to primary when ids are stale', () => {
    expect(getSelectedIds({ layers, selectedLayerId: 'b', selectedLayerIds: ['a'] })).toEqual(['b']);
    expect(getSelectedIds({ layers, selectedLayerId: 'b', selectedLayerIds: ['a', 'b'] })).toEqual(['a', 'b']);
  });
});
