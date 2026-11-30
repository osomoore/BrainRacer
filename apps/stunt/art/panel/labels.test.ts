import { describe, expect, it } from 'vitest';
import { extentY, heightLines, labelScale, rampLabelSide, rampPlateEdgeY } from './labels';

describe('labelScale', () => {
  it('keeps labels >= 40 px on screen at any zoom', () => {
    for (const z of [0.32, 0.4, 0.6, 0.8, 1, 1.1]) {
      const s = labelScale(z, 64);
      expect(64 * z * s).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(s).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('operator label side', () => {
  it('is below an addition and above a subtraction', () => {
    expect(rampLabelSide('+')).toBe('below');
    expect(rampLabelSide('-')).toBe('above');
  });
  const up = [{ x: 0, y: 500 }, { x: 100, y: 500 }, { x: 300, y: 300 }, { x: 400, y: 300 }];
  it('finds the vertical extent of the ground over a range', () => {
    expect(extentY(up, 150, 250)).toEqual({ top: 350, bottom: 450 });
  });
  it('hangs under the lowest ground for + and over the highest for −', () => {
    expect(rampPlateEdgeY('below', up, 200, 50, 20, 34)).toBe(450 + 34 + 20);
    expect(rampPlateEdgeY('above', up, 200, 50, 20, 34)).toBe(350 - 20);
    expect(rampPlateEdgeY('above', up, 200, 50, 20, 34, 100)).toBe(100);
  });
});

describe('heightLines', () => {
  it('lists every integer height with every fifth stronger', () => {
    const l = heightLines(1, 10, 5);
    expect(l.map((x) => x.h)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(l.filter((x) => x.strong).map((x) => x.h)).toEqual([5, 10]);
  });
});
