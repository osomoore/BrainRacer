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
    it(`jump ${d}: the solved flight lands on the exit platform`, () => {
      const h0 = d < 0 ? 9 : 0, h1 = h0 + d;
      const len = STYLE_GEOM.jump.length(d);
      const j = solveJump(0, len, h0, h1, U, GY);
      expect(Number.isFinite(j.speed)).toBe(true);
      const vx = j.speed * Math.cos(j.theta), vy = -j.speed * Math.sin(j.theta);
      const t = (j.tx - j.kx) / vx;
      const y = j.ky + vy * t + 0.5 * STUNT_GEOM.gravity * t * t;
      expect(y).toBeCloseTo(yOf(h1), 3);
      expect(j.tx).toBeGreaterThan(len);
      expect(j.tx).toBeLessThan(len + STUNT_GEOM.runOut * 0.6);
    });
  }
});
