import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import type { StyleId } from '../core/types';
import { STYLE_GEOM, solveJump, type MathSpan } from './styles';

const U = STUNT.unitPx;
const GY = 2000;
const mk = (style: StyleId, h0: number, h1: number): MathSpan => ({ x0: 500, x1: 500 + STYLE_GEOM[style].length(h1 - h0), h0, h1, unitPx: U, groundY: GY });

describe('styles', () => {
  const styles: StyleId[] = ['stairs', 'ramp', 'jump'];
  for (const style of styles) {
    it(`${style}: endpoints exact, continuous, delta -9..9 and 0`, () => {
      const sg = STYLE_GEOM[style];
      for (let h0 = 0; h0 <= 19; h0 += 1) {
        for (const d of [-9, -5, -1, 0, 1, 3, 9]) {
          const h1 = h0 + d;
          if (h1 < 0 || h1 > 19) continue;
          const s = mk(style, h0, h1);
          expect(s.x1 - s.x0).toBe(sg.length(d));
          const a = sg.carPath(s, 0);
          const b = sg.carPath(s, 1);
          expect(a.x).toBeCloseTo(s.x0, 6);
          expect(a.y).toBeCloseTo(GY - h0 * U, 6);
          expect(b.x).toBeCloseTo(s.x1, 6);
          expect(b.y).toBeCloseTo(GY - h1 * U, 4);
          const dur = sg.duration(s, STUNT_GEOM.speed);
          expect(dur).toBeGreaterThan(0);
          let prev = a;
          for (let i = 1; i <= 600; i++) {
            const p = sg.carPath(s, i / 600);
            expect(Number.isFinite(p.x + p.y + p.angle)).toBe(true);
            expect(Math.hypot(p.x - prev.x, p.y - prev.y)).toBeLessThan(((dur * STUNT_GEOM.speed) / 600) * 6 + 40);
            prev = p;
          }
          const g = sg.ground(s.x0, h0, h1, U, GY);
          expect(g.top[0].x).toBe(s.x0);
          expect(g.top[0].y).toBe(GY - h0 * U);
          for (let i = 1; i < g.top.length; i++) expect(g.top[i].x).toBeGreaterThanOrEqual(g.top[i - 1].x);
          if (style !== 'jump') {
            expect(g.top[g.top.length - 1].x).toBeCloseTo(s.x1, 6);
            expect(g.top[g.top.length - 1].y).toBeCloseTo(GY - h1 * U, 6);
            expect(g.gaps).toEqual([]);
          }
        }
      }
    });
  }
  it('stairs: one step per unit and car path touches the noses', () => {
    const s = mk('stairs', 2, 6);
    const g = STYLE_GEOM.stairs.ground(s.x0, 2, 6, U, GY);
    const risers = g.top.filter((p, i) => i > 0 && p.x === g.top[i - 1].x);
    expect(risers.length).toBe(4);
    for (let j = 1; j <= 4; j++) {
      const nose = g.top[2 * j - 1 + (j > 0 ? 0 : 0)];
      void nose;
    }
    // rising: top of each riser lies on the car line
    const noses = g.top.filter((p, i) => i > 0 && p.x === g.top[i - 1].x && p.y < g.top[i - 1].y);
    for (const n of noses) {
      const u = (n.x - s.x0) / (s.x1 - s.x0);
      expect(STYLE_GEOM.stairs.carPath(s, u).y).toBeCloseTo(n.y, 4);
    }
    const down = mk('stairs', 6, 2);
    const gd = STYLE_GEOM.stairs.ground(down.x0, 6, 2, U, GY);
    expect(gd.top.filter((p, i) => i > 0 && p.x === gd.top[i - 1].x).length).toBe(4);
    for (let i = 1; i < gd.top.length; i++) {
      if (gd.top[i].x === gd.top[i - 1].x) {
        const n = gd.top[i - 1];
        const u = (n.x - down.x0) / (down.x1 - down.x0);
        expect(STYLE_GEOM.stairs.carPath(down, u).y).toBeCloseTo(n.y, 4);
      }
    }
  });
  it('ramp: angle matches direction, rounded ends', () => {
    const s = mk('ramp', 1, 6);
    expect(STYLE_GEOM.ramp.carPath(s, 0).angle).toBeCloseTo(0, 6);
    expect(STYLE_GEOM.ramp.carPath(s, 0.5).angle).toBeLessThan(0);
    const d = mk('ramp', 6, 1);
    expect(STYLE_GEOM.ramp.carPath(d, 0.5).angle).toBeGreaterThan(0);
  });
  it('jump: apex above both ends, gap after kicker, lands exactly', () => {
    for (let h0 = 0; h0 <= 19; h0++) {
      for (let h1 = 0; h1 <= 19; h1++) {
        if (Math.abs(h1 - h0) > 9) continue;
        const s = mk('jump', h0, h1);
        const j = solveJump(s);
        expect(j.flight).toBeGreaterThan(0);
        expect(j.kx).toBeLessThan(s.x1);
        const peakT = j.vy / STUNT_GEOM.gravity;
        const apexY = j.ky - (j.vy * peakT - 0.5 * STUNT_GEOM.gravity * peakT * peakT);
        expect(apexY).toBeLessThan(Math.min(j.ky, j.ty) - 1);
        const g = STYLE_GEOM.jump.ground(s.x0, h0, h1, U, GY);
        expect(g.gaps).toEqual([[j.kx, s.x1]]);
        const end = j.kx + j.vx * j.flight;
        expect(end).toBeCloseTo(s.x1, 6);
        const endY = j.ky - (j.vy * j.flight - 0.5 * STUNT_GEOM.gravity * j.flight ** 2);
        expect(endY).toBeCloseTo(GY - h1 * U, 4);
      }
    }
  });
  it('jump airborne flag flips after the kicker', () => {
    const s = mk('jump', 3, 6);
    expect(STYLE_GEOM.jump.carPath(s, 0.01).airborne).toBe(false);
    expect(STYLE_GEOM.jump.carPath(s, 0.9).airborne).toBe(true);
  });
});
