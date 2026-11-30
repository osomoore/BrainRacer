import { describe, expect, it } from 'vitest';
import { STUNT } from '../config';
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
  }
  it('hoops sit in the air above the ground', () => {
    const sh = FEATURE_GEOM.hoops.shape(0, 500, STUNT.unitPx);
    expect(sh.hoops?.length).toBeGreaterThan(0);
    for (const h of sh.hoops!) expect(h.y).toBeLessThan(500 - STUNT.unitPx);
  });
});
