import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex, normalizeHex } from './color';

describe('color helpers', () => {
  it('normalizes short and long hex values', () => {
    expect(normalizeHex('#FFF')).toBe('#ffffff');
    expect(normalizeHex('d4923a')).toBe('#d4923a');
    expect(normalizeHex('#d4923acc')).toBe('#d4923a');
  });

  it('round-trips copper through HSV', () => {
    const hsv = hexToHsv('#d4923a');
    expect(hsvToHex(hsv.h, hsv.s, hsv.v)).toBe('#d4923a');
  });
});
