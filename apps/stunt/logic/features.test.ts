import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import type { FeatureId } from '../core/types';
import { FEATURE_GEOM } from './features';

const IDS = Object.keys(FEATURE_GEOM) as FeatureId[];

describe('stunt features', () => {
  for (const id of IDS) {
    it(`${id}: ground starts and ends at the base height, x increasing, gaps inside`, () => {
      const fg = FEATURE_GEOM[id];
      const sh = fg.shape(1000, 500, STUNT.unitPx);
      expect(sh.pts[0]).toEqual({ x: 1000, y: 500 });
      expect(sh.pts[sh.pts.length - 1]).toEqual({ x: 1000 + fg.length, y: 500 });
      for (let i = 1; i < sh.pts.length; i++) expect(sh.pts[i].x).toBeGreaterThanOrEqual(sh.pts[i - 1].x);
      for (const [a, b] of sh.gaps) { expect(a).toBeGreaterThan(1000); expect(b).toBeLessThan(1000 + fg.length); expect(b).toBeGreaterThan(a); }
      if (sh.kick) expect(Number.isFinite(sh.kick.speed)).toBe(true);
    });
    it(`${id}: tricks are math-neutral: ground stays within ${STUNT_GEOM.trickMaxUnits} unit of the baseline (pits excluded)`, () => {
      const sh = FEATURE_GEOM[id].shape(1000, 500, STUNT.unitPx);
      const lim = STUNT_GEOM.trickMaxUnits * STUNT.unitPx + 1e-6;
      for (const p of sh.pts) {
        if (sh.gaps.some(([a, b]) => p.x > a && p.x < b)) continue;
        expect(Math.abs(p.y - 500)).toBeLessThanOrEqual(lim);
      }
    });
    it(`${id}: no vertical steps in the ground`, () => {
      const sh = FEATURE_GEOM[id].shape(1000, 500, STUNT.unitPx);
      for (let i = 1; i < sh.pts.length; i++) {
        const a = sh.pts[i - 1], b = sh.pts[i];
        if (sh.gaps.some(([g0, g1]) => a.x >= g0 - 1e-6 && b.x <= g1 + 1e-6)) continue;
        expect(!(Math.abs(b.y - a.y) > 2 && b.x - a.x < 1)).toBe(true);
      }
    });
  }
  it('hoops sit in the air above the ground', () => {
    const sh = FEATURE_GEOM.hoops.shape(0, 500, STUNT.unitPx);
    expect(sh.hoops?.length).toBeGreaterThan(0);
    for (const h of sh.hoops!) expect(h.y).toBeLessThan(500 - STUNT.unitPx);
  });
  it('hill and kicker still throw the car into a real hop (apex well above the 0.75-unit ground)', () => {
    for (const id of ['hill', 'kicker'] as const) {
      const k = FEATURE_GEOM[id].shape(0, 0, STUNT.unitPx).kick!;
      const apex = (k.vy! * k.vy!) / (2 * STUNT_GEOM.gravity);
      expect(apex).toBeGreaterThan(0.6 * STUNT.unitPx);
    }
  });
});
