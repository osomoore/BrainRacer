import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import { LEVEL_IDS, type Answer, type Panel } from '../core/types';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { PROBLEM_KINDS } from './problems';
import { planRun } from './run';

const at = { originX: 0, groundY: 2000, maxHeight: 19 };

function plan(p: Panel, ans: Answer, maxHeight = 19) {
  const k = PROBLEM_KINDS[p.problem.ask];
  const o = k.evaluate(p.problem, ans);
  const g = panelGeometry(p, o.rampDelta, { ...at, maxHeight });
  return { g, r: planRun(p, g, ans), o };
}

describe('planRun', () => {
  for (const level of LEVEL_IDS) {
    it(`${level}: pass and crash plans are sane`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const t = generateTrack(seed, level);
        for (const p of t.panels) {
          const k = PROBLEM_KINDS[p.problem.ask];
          for (const ans of [k.correct(p.problem), p.problem.initial]) {
            const { g, r, o } = plan(p, ans, t.maxHeight);
            const half = STUNT.carFitUnits * g.unitPx * 1.4;
            expect(r.outcome.pass).toBe(o.pass);
            const s = r.samples;
            expect(s[0].t).toBe(0);
            expect(s[0].x).toBeCloseTo(g.entryWallX + g.wallThick + half, 6);
            expect(s[s.length - 1].t).toBeCloseTo(r.duration, 9);
            let turn = 0;
            for (let i = 1; i < s.length; i++) {
              expect(s[i].t).toBeGreaterThan(s[i - 1].t);
              expect(Number.isFinite(s[i].x + s[i].y + s[i].angle)).toBe(true);
              const dt = s[i].t - s[i - 1].t;
              const step = Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
              // loop pace and jump launches stay under this; no teleporting
              expect(step).toBeLessThan(dt * 2400 + 1);
              turn = Math.max(turn, Math.abs(s[i].angle - s[i - 1].angle));
            }
            expect(turn).toBeLessThan(0.9);
            expect(r.featureTimes.length).toBe(p.features.length);
            r.featureTimes.forEach((f, i) => {
              expect(f.feature).toBe(p.features[i]);
              expect(f.leave).toBeGreaterThan(f.enter);
              if (i > 0) expect(f.enter).toBeGreaterThanOrEqual(r.featureTimes[i - 1].leave - 1e-9);
            });
            if (o.pass) {
              expect(r.impact).toBeUndefined();
              const last = s[s.length - 1];
              expect(last.x).toBeCloseTo(g.exitWallX + g.wallThick + STUNT_GEOM.passRunOn, 4);
              expect(last.y).toBeCloseTo(g.groundY - o.arrival * g.unitPx, 4);
            } else {
              const im = r.impact!;
              expect(im.x).toBeCloseTo(g.exitWallX, 3);
              expect(im.vx).toBeGreaterThan(0);
              expect(s[s.length - 1].x + half).toBeCloseTo(g.exitWallX, 3);
              expect(Math.max(...s.map((q) => q.x + half))).toBeLessThanOrEqual(g.exitWallX + 1e-3);
            }
          }
        }
      }
    });
  }
  it('honours carHalfLen and loop angle reaches -2π with continuous angle', () => {
    const t = generateTrack(7, 'medium');
    const p = t.panels.find((x) => x.features.includes('loop')) ?? t.panels[0];
    const k = PROBLEM_KINDS[p.problem.ask];
    const ans = k.correct(p.problem);
    const g = panelGeometry(p, k.evaluate(p.problem, ans).rampDelta, at);
    const r = planRun(p, g, ans, { carHalfLen: 50 });
    expect(r.samples[0].x).toBeCloseTo(g.entryWallX + g.wallThick + 50, 6);
    if (p.features.includes('loop')) {
      expect(Math.min(...r.samples.map((q) => q.angle))).toBeLessThan(-2 * Math.PI + 0.3);
    }
  });
});
