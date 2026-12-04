import { describe, expect, it } from 'vitest';
import { applyVibrancy, hexToHsl, hslToHex } from './color';

describe('garden color helpers', () => {
  it('round-trips representative hex colors through HSL', () => {
    for (const hex of ['#7cbd4a', '#e2667a', '#000000', '#ffffff', '#abc']) {
      expect(hslToHex(hexToHsl(hex))).toBe(hex.length === 4 ? '#aabbcc' : hex);
    }
  });

  it('can remove all saturation', () => {
    expect(applyVibrancy('#e2667a', 0)).toBe('#a4a4a4');
  });

  it('keeps the original color at the identity vibrancy', () => {
    expect(applyVibrancy('#7cbd4a', 1)).toBe('#7cbd4a');
  });

  it('leaves grey colors grey at every vibrancy', () => {
    expect(applyVibrancy('#808080', 0)).toBe('#808080');
    expect(applyVibrancy('#808080', 3)).toBe('#808080');
  });

  // The shipped outline palette is already fully saturated, so a saturation-only control would be
  // dead above 1. Raising vibrancy must still visibly change these.
  it('still brightens colors that are already fully saturated', () => {
    for (const hex of ['#3dff7a', '#ff3b5c']) {
      expect(hexToHsl(hex).s).toBeCloseTo(1, 3);
      expect(applyVibrancy(hex, 2)).not.toBe(hex);
      expect(hexToHsl(applyVibrancy(hex, 2)).l).toBeCloseTo(0.5, 2);
    }
  });

  // #ffc400 is already S=1 at L=0.5, the most chroma that hue can carry, so there is nothing left
  // to add. Unchanged is correct here, not a dead control.
  it('leaves a color that is already at full chroma alone', () => {
    const { s, l } = hexToHsl('#ffc400');
    expect(s).toBeCloseTo(1, 3);
    expect(l).toBeCloseTo(0.5, 3);
    expect(applyVibrancy('#ffc400', 2)).toBe('#ffc400');
    expect(applyVibrancy('#ffc400', 0.5)).not.toBe('#ffc400');
  });

  it('moves monotonically toward full chroma as vibrancy rises', () => {
    const chroma = (hex: string) => { const { s, l } = hexToHsl(hex); return s * (1 - Math.abs(2 * l - 1)); };
    const steps = [0, 0.5, 1, 1.5, 2].map(v => chroma(applyVibrancy('#3dff7a', v)));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThanOrEqual(steps[i - 1] - 1e-6);
  });
});
