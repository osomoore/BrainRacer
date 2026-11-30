import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import { LEVEL_IDS } from '../core/types';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { FEATURE_GEOM } from './features';
import { PROBLEM_KINDS } from './problems';

const at = { originX: 1000, groundY: 3000, maxHeight: 19 };

describe('panelGeometry', () => {
  for (const level of LEVEL_IDS) {
    it(`${level}: segments are contiguous, walls and heights consistent`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const t = generateTrack(seed, level);
        for (const p of t.panels) {
          const k = PROBLEM_KINDS[p.problem.ask];
          for (const ans of [k.correct(p.problem), p.problem.initial]) {
            const o = k.evaluate(p.problem, ans);
            const g = panelGeometry(p, o.rampDelta, { ...at, maxHeight: t.maxHeight });
            const s = g.segments;
            expect(s[0].kind).toBe('entry');
            expect(s[0].x0).toBe(g.entryWallX + g.wallThick);
            expect(s[0].x1 - s[0].x0).toBe(STUNT_GEOM.runIn);
            expect(s.filter((x) => x.kind === 'math').length).toBe(1);
            expect(s[s.length - 1].kind).toBe('exit');
            const gj = p.style === 'gatejump';
            for (let i = 1; i < s.length; i++) {
              // A gate jump's exit run starts after the gate wall (the car flies through it).
              expect(s[i].x0).toBe(gj && s[i].kind === 'exit' ? g.exitWallX + g.wallThick : s[i - 1].x1);
              expect(s[i].h0).toBe(s[i - 1].h1);
            }
            s.filter((x) => x.kind === 'feature').forEach((f, i) => {
              expect(f.feature).toBe(p.features[i]);
              expect(f.h0).toBe(f.h1);
              expect(f.x1 - f.x0).toBeGreaterThanOrEqual(FEATURE_GEOM[f.feature!].length - 1e-6); // + planned landing run
            });
            const exit = s[s.length - 1];
            if (gj) {
              expect(exit.x1).toBe(g.nextOriginX);
              expect(g.ground.gaps.some(([a, b]) => a < g.exitWallX && b > g.exitWallX + g.wallThick)).toBe(true);
              expect(g.width).toBe(g.nextOriginX - g.originX);
            } else {
              expect(exit.x1).toBe(g.exitWallX);
              expect(exit.x1 - exit.x0).toBeGreaterThanOrEqual(STUNT_GEOM.runOut - 1e-6);
              expect(g.width).toBe(g.exitWallX + g.wallThick - g.originX);
              expect(g.nextOriginX).toBe(g.exitWallX);
            }
            expect(g.openingPx).toBe(STUNT.openingUnits * STUNT.unitPx);
            for (const seg of s) {
              expect(seg.h0).toBeGreaterThanOrEqual(0);
              expect(seg.h1).toBeLessThanOrEqual(t.maxHeight);
            }
            for (let i = 1; i < g.ground.top.length; i++) expect(g.ground.top[i].x).toBeGreaterThanOrEqual(g.ground.top[i - 1].x);
            expect(g.ground.top[0].x).toBe(s[0].x0);
          }
        }
      }
    });
  }
  it('clamps drawing to 0..maxHeight', () => {
    const t = generateTrack(3, 'easy');
    const g = panelGeometry(t.panels[0], 50, { ...at, maxHeight: 9 });
    expect(g.segments.find((x) => x.kind === 'math')!.h1).toBe(9);
    const g2 = panelGeometry(t.panels[0], -50, { ...at, maxHeight: 9 });
    expect(g2.segments.find((x) => x.kind === 'math')!.h1).toBe(0);
  });
});

describe('live-ramp panels keep their walls', () => {
  it('exit wall does not move when the player changes the ramp', async () => {
    const { generateTrack } = await import('./generator');
    let checked = 0;
    for (let seed = 1; seed < 200 && checked < 20; seed++) {
      for (const panel of generateTrack(seed, 'hard').panels) {
        if (panel.problem.ask === 'result') continue;
        const at = { originX: 0, groundY: 0, maxHeight: 19 };
        const walls = [-9, -3, 0, 4, 9].map((d) => panelGeometry(panel, d, at).exitWallX);
        expect(new Set(walls).size).toBe(1);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});
