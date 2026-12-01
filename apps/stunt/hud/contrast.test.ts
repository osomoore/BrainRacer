import { describe, expect, it } from 'vitest';
import { STUNT_HUD } from '../config';

const lum = (c: number): number => {
  const f = (v: number): number => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f((c >> 16) & 255) + 0.7152 * f((c >> 8) & 255) + 0.0722 * f(c & 255);
};
const ratio = (a: number, b: number): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('unknown box', () => {
  it('border contrasts strongly with every fill', () => {
    for (const fill of [STUNT_HUD.unknownColor, STUNT_HUD.passTint, STUNT_HUD.failTint]) expect(ratio(STUNT_HUD.boxBorder, fill)).toBeGreaterThan(7);
  });
});
