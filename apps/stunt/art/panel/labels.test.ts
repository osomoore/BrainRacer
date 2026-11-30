import { describe, expect, it } from 'vitest';
import { labelScale, layoutLabels } from './labels';

describe('labelScale', () => {
  it('keeps labels >= 40 px on screen at any zoom', () => {
    for (const z of [0.32, 0.4, 0.6, 0.8, 1, 1.1]) {
      const s = labelScale(z, 60);
      expect(60 * z * s).toBeGreaterThanOrEqual(40 - 1e-6);
      expect(s).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('layoutLabels', () => {
  const unit = 90, fontScreen = 48;
  it('shows every unit when zoomed in', () => {
    const l = layoutLabels(9, 1.1, unit, 40, [0, 5]);
    expect(l.map((s) => s.height)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('thins at low zoom but keeps 0, the opening and 10', () => {
    const l = layoutLabels(19, 0.32, unit, fontScreen, [0, 7, 10]);
    const hs = l.map((s) => s.height);
    expect(hs).toContain(0); expect(hs).toContain(7); expect(hs).toContain(10);
    expect(hs.length).toBeLessThan(15);
    expect(hs).not.toContain(6); expect(hs).not.toContain(8);
  });
  it('nudges colliding forced labels apart', () => {
    const l = layoutLabels(19, 0.32, unit, fontScreen, [0, 1]);
    expect(l.find((s) => s.height === 0)!.dy).toBeGreaterThan(0);
  });
  it('ignores forced heights outside the ruler', () => {
    expect(layoutLabels(9, 1, unit, 48, [0, 10]).map((s) => s.height)).not.toContain(10);
  });
});
