import { describe, expect, it } from 'vitest';
import {
  applyFindEdgesImageData,
  applyMosaicImageData,
  applyOilPaintImageData,
  applyPinchImageData,
  applyTwirlImageData,
  applyWaveImageData,
} from './classicFilters';

/** jsdom has no canvas ImageData — filters only need data/width/height. */
function makeImage(w: number, h: number, fill?: [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  if (fill) {
    for (let i = 0; i < data.length; i += 4) data.set(fill, i);
  }
  return { data, width: w, height: h } as ImageData;
}

describe('classicFilters extras', () => {
  it('mosaic averages cells', () => {
    const img = makeImage(4, 4);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4;
        img.data[i] = x < 2 ? 0 : 200;
        img.data[i + 1] = 10;
        img.data[i + 2] = 20;
        img.data[i + 3] = 255;
      }
    }
    applyMosaicImageData(img, 2);
    expect(img.data[0]).toBe(img.data[4]);
    expect(img.data[1]).toBe(10);
  });

  it('twirl leaves a solid fill unchanged', () => {
    const img = makeImage(16, 16, [40, 80, 120, 255]);
    applyTwirlImageData(img, 90, 100);
    expect(img.data[0]).toBe(40);
    expect(img.data[1]).toBe(80);
    expect(img.data[2]).toBe(120);
  });

  it('wave and pinch keep alpha', () => {
    const img = makeImage(12, 12, [90, 20, 10, 200]);
    applyWaveImageData(img, 4, 8, 0);
    applyPinchImageData(img, 50);
    expect(img.data[3]).toBe(200);
  });

  it('oil paint keeps dimensions', () => {
    const img = makeImage(8, 8, [12, 34, 56, 255]);
    applyOilPaintImageData(img, 2, 8);
    expect(img.width).toBe(8);
    expect(img.data[0]).toBe(12);
  });

  it('find edges on a flat plate stays near white', () => {
    const img = makeImage(10, 10, [128, 128, 128, 255]);
    applyFindEdgesImageData(img, 100);
    expect(img.data[0]).toBeGreaterThan(240);
  });
});
