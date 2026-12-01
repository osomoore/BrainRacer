import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import { gateGround, gateShape, solveJump, STYLE_GEOM } from './styles';

const U = STUNT.unitPx, GY = 2000;
const yOf = (h: number) => GY - h * U;

describe('math transitions are always a jumped gap', () => {
  it('every generator style leaves a gap in the transition and the cannon fires over the chasm', () => {
    for (const [style, d] of [['jump', -4], ['jump', 0], ['jump', 2], ['booster', 3], ['bouncer', 5], ['cannon', 6], ['cannon', 12]] as const) {
      const h0 = d < 0 ? 12 : 1;
      const g = STYLE_GEOM[style].ground(0, h0, h0 + d, U, GY);
      expect(g.gaps.length, `${style} ${d}`).toBeGreaterThan(0);
      for (const [a, b] of g.gaps) expect(b - a).toBeGreaterThan(60);
    }
    const c = STYLE_GEOM.cannon.ground(0, 1, 13, U, GY);
    expect(c.pad).toBeDefined();
    expect(c.pad!.x1).toBeLessThan(c.gaps[0][0]);
  });
});

describe('ramp styles', () => {
  for (let d = -9; d <= 9; d++) {
    it(`curve ${d}: smooth from start to arrival`, () => {
      const len = STYLE_GEOM.curve.length(d);
      const g = STYLE_GEOM.curve.ground(0, 9, 9 + d, U, GY);
      expect(g.top[0].y).toBeCloseTo(yOf(9));
      expect(g.top[g.top.length - 1]).toEqual({ x: len, y: yOf(9 + d) });
    });
    it(`jump ${d}: the solved flight touches down on the landing ramp, tangent, which eases onto the arrival height`, () => {
      const h0 = d < 0 ? 9 : 0, h1 = h0 + d;
      const len = STYLE_GEOM.jump.length(d);
      const j = solveJump(0, len, h0, h1, U, GY);
      expect(Number.isFinite(j.speed)).toBe(true);
      const vx = j.speed * Math.cos(j.theta), vy = -j.speed * Math.sin(j.theta);
      const t = (j.tx - j.kx) / vx;
      expect(j.ky + vy * t + 0.5 * STUNT_GEOM.gravity * t * t).toBeCloseTo(j.ty, 3);
      const slope = (vy + STUNT_GEOM.gravity * t) / vx;
      const r = j.ramp;
      const chord = (r[1].y - r[0].y) / (r[1].x - r[0].x);
      if (slope < 0.25) expect(Math.abs(chord - slope)).toBeLessThan(0.25);
      else expect(Math.abs(chord / slope - 1)).toBeLessThan(0.05);
      expect(r[r.length - 1]).toEqual({ x: len, y: yOf(h1) });
    });
  }
  for (const style of ['booster', 'bouncer'] as const) {
    for (let d = 1; d <= 12; d += 1) {
      it(`${style} +${d}: ends flat on the ledge at the result height inside its length, with a launch element`, () => {
        const len = STYLE_GEOM[style].length(d);
        const g = STYLE_GEOM[style].ground(0, 3, 3 + d, U, GY);
        const last = g.top[g.top.length - 1];
        expect(last.y).toBeCloseTo(yOf(3 + d));
        expect(last.x).toBeLessThanOrEqual(len + 1e-6);
        for (let i = 1; i < g.top.length; i++) expect(g.top[i].x).toBeGreaterThanOrEqual(g.top[i - 1].x);
        if (style === 'booster') { expect(g.boosts?.length).toBe(1); expect(g.kick?.vy).toBeLessThan(0); }
        else { expect(g.pad!.vy).toBeGreaterThan(0); expect(g.gaps.length).toBe(1); }
      });
    }
  }
  it('booster and bouncer going down fall back to the jump drop-off', () => {
    for (const style of ['booster', 'bouncer'] as const) {
      const g = STYLE_GEOM[style].ground(0, 12, 6, U, GY);
      expect(g.gaps.length).toBe(1);
      expect(g.kick).toBeDefined();
    }
  });
});

describe('gate jump (same for every height)', () => {
  const gs = gateShape(U);
  it('passes the gate middle a little above the opening floor and is airborne at the hand-over plane', () => {
    const yAt = (dx: number) => gs.ky + gs.b * (dx - gs.lipDx) + gs.a * (dx - gs.lipDx) ** 2;
    expect(yAt(gs.midDx)).toBeCloseTo(-STUNT_GEOM.gjClear * U, 5);
    expect(yAt(gs.planeDx)).toBeLessThan(-1);
    expect(gs.landDx).toBeGreaterThan(gs.planeDx);
    expect(gs.planeY).toBeCloseTo(yAt(gs.planeDx), 6);
    expect(gs.vx).toBeLessThanOrEqual(STUNT_GEOM.gjVxMax + 1e-6);
  });
  it('the gate flight leaves a rounded dip and meets the far shoulder tangent at the arrival height', () => {
    const gg = gateGround(0, 0, U);
    for (let i = 1; i < gg.pts.length; i++) expect(gg.pts[i].x).toBeGreaterThanOrEqual(gg.pts[i - 1].x);
    expect(gg.gap).toEqual([gs.lipDx, gs.landDx]);
    expect(gg.plane).toBe(gs.planeDx);
    expect(gg.pts.at(-1)!.x).toBeGreaterThan(gs.landDx);
    expect(gg.pts.at(-1)!.y).toBeCloseTo(0, 6);
    expect(gg.pts.find((p) => p.x === gs.landDx)!.y).toBeCloseTo(0, 6);
    // The kicker reaches the exact launch point; no ground points bridge the open flight.
    expect(gg.pts.find((p) => p.x === gs.lipDx)!.y).toBeCloseTo(gs.ky, 6);
    expect(gg.pts.filter((p) => p.x > gs.lipDx && p.x < gs.landDx)).toHaveLength(0);
    const lipIndex = gg.pts.findIndex((p) => p.x === gs.lipDx);
    expect(Math.max(...gg.pts.slice(0, lipIndex).map((p) => p.y))).toBeGreaterThan(gs.ky);
    const [touchdown, next] = gg.pts.slice(lipIndex + 1);
    const flightDx = gs.landDx - gs.lipDx;
    expect(gs.ky + gs.b * flightDx + gs.a * flightDx ** 2).toBeCloseTo(touchdown.y, 6);
    const tangent = gs.b + 2 * gs.a * flightDx;
    const firstChord = (next.y - touchdown.y) / (next.x - touchdown.x);
    expect(firstChord).toBeCloseTo(tangent, 1);
  });
});
