import { describe, expect, it } from 'vitest';
import { STUNT_GEOM } from '../config';
import type { FeatureId } from '../core/types';
import { FEATURE_GEOM } from './features';

const IDS = Object.keys(FEATURE_GEOM) as FeatureId[];
const mod2pi = (a: number): number => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

describe('features', () => {
  for (const id of IDS) {
    it(`${id} is math-neutral and continuous`, () => {
      const g = FEATURE_GEOM[id];
      expect(g.length).toBe(STUNT_GEOM.featureLen[id]);
      expect(g.speed).toBe(STUNT_GEOM.featureSpeed[id]);
      const a = g.offset(0);
      const b = g.offset(1);
      expect(a.dyUp).toBeCloseTo(0, 6);
      expect(b.dyUp).toBeCloseTo(0, 6);
      expect(a.dx).toBeCloseTo(0, 6);
      expect(b.dx).toBeCloseTo(0, 6);
      const d = mod2pi(b.angle - a.angle);
      expect(Math.min(d, 2 * Math.PI - d)).toBeLessThan(1e-6);
      let prev = a;
      const N = 4000;
      for (let i = 1; i <= N; i++) {
        const o = g.offset(i / N);
        expect(Number.isFinite(o.dx + o.dyUp + o.angle)).toBe(true);
        const px = (o.dx - prev.dx) + g.length / N;
        expect(Math.hypot(px, o.dyUp - prev.dyUp)).toBeLessThan(g.pathLength / N * 1.5 + 1);
        expect(Math.abs(o.angle - prev.angle)).toBeLessThan(0.05);
        prev = o;
      }
    });
  }
  it('loop goes through 2π, upside down at the top, radius R', () => {
    const g = FEATURE_GEOM.loop;
    const R = STUNT_GEOM.loopRadius;
    expect(Math.abs(g.offset(1).angle)).toBeCloseTo(2 * Math.PI, 6);
    const uTop = (g.length / 2 + Math.PI * R) / g.pathLength;
    const top = g.offset(uTop);
    expect(top.dyUp).toBeCloseTo(2 * R, 4);
    expect(Math.abs(top.angle)).toBeCloseTo(Math.PI, 4);
    expect(g.airborne(uTop)).toBe(false);
  });
  it('hoops are airborne in the middle only', () => {
    const g = FEATURE_GEOM.hoops;
    expect(g.airborne(0.5)).toBe(true);
    expect(g.airborne(0.02)).toBe(false);
    expect(g.offset(0.5).dyUp).toBeCloseTo(STUNT_GEOM.hoopHop, 6);
  });
});
