import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import { solveJump, STYLE_GEOM } from './styles';

const U = STUNT.unitPx, GY = 2000;
const yOf = (h: number) => GY - h * U;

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
      // First chord of the ramp (1/16 of it) vs the flight slope: within 5% = a tangent touchdown.
      const chord = (r[1].y - r[0].y) / (r[1].x - r[0].x);
      // Near the top of the arc (big up-jumps) the flight is almost level: then the ramp is almost flat too.
      if (slope < 0.25) expect(Math.abs(chord - slope)).toBeLessThan(0.25);
      else expect(Math.abs(chord / slope - 1)).toBeLessThan(0.05);
      expect(r[r.length - 1]).toEqual({ x: len, y: yOf(h1) });
    });
  }
});
