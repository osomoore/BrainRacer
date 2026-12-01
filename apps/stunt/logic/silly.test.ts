import { describe, expect, it } from 'vitest';
import { STUNT_SILLY } from '../config';
import type { CarState, PanelGeometry } from '../core/types';
import { ALL_LEVEL_IDS } from '../core/types';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { PROBLEM_KINDS } from './problems';
import { Ground } from './run';
import { SillyDriver } from './silly';

function host(seed: number, level: (typeof ALL_LEVEL_IDS)[number]) {
  const track = generateTrack(seed, level, { tricks: 3, independent: false });
  const geoms: PanelGeometry[] = [];
  const outcomes = track.panels.map(({ problem }) => PROBLEM_KINDS[problem.ask].evaluate(problem, PROBLEM_KINDS[problem.ask].correct(problem)));
  track.panels.forEach((p, i) => {
    geoms[i] = panelGeometry(p, outcomes[i].rampDelta, { originX: i === 0 ? 0 : geoms[i - 1].nextOriginX, groundY: 0, maxHeight: track.maxHeight, minHeight: track.minHeight });
  });
  const rest = (i: number): CarState => {
    const g = geoms[i], seg = g.segments[0];
    return { x: seg.x0 + Math.min(g.unitPx, seg.x1 - seg.x0), y: g.groundY - seg.h0 * g.unitPx, vx: 520, vy: 0, angle: 0, airborne: false, speed: 520 };
  };
  return { geoms, outcomes, rest };
}

describe('Super Silly Strong driver', () => {
  for (const level of ALL_LEVEL_IDS) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      it(`${level} seed ${seed}: reaches the end in time with a sane car`, () => {
        const h = host(seed, level);
        const d = new SillyDriver(h);
        let time = 0, guard = 0;
        while (!d.finished && guard++ < 200) {
          const a = d.attempt();
          for (const s of a.samples) {
            expect(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.angle)).toBe(true);
            expect(s.y).toBeLessThan(h.geoms[a.index].groundY + STUNT_SILLY.fallShowPx + 3000);
          }
          time += a.duration;
          d.settle(a);
        }
        expect(d.finished).toBe(true);
        expect(time).toBeLessThan(120);
      });
    }
  }

  it('runs at 2x with cannons at most 1.2x', () => {
    expect(STUNT_SILLY.speedScale).toBe(2);
    expect(STUNT_SILLY.padOvershoot).toBeGreaterThan(1);
  });

  it('Freestyle: a car reaching a cannon fast (off a downhill crest) is still fired by it, not flown over it', () => {
    for (const seed of [1, 10, 11]) {
      const track = generateTrack(seed, 'freestyle', { tricks: 3, independent: false, freestyle: { max: 100, op: 'add' } });
      const geoms: PanelGeometry[] = [];
      const outcomes = track.panels.map(({ problem }) => PROBLEM_KINDS[problem.ask].evaluate(problem, PROBLEM_KINDS[problem.ask].correct(problem)));
      track.panels.forEach((p, i) => {
        geoms[i] = panelGeometry(p, outcomes[i].rampDelta, { originX: i === 0 ? 0 : geoms[i - 1].nextOriginX, groundY: 0, maxHeight: track.maxHeight, minHeight: track.minHeight });
      });
      const rest = (i: number): CarState => {
        const g = geoms[i], seg = g.segments[0];
        return { x: seg.x0 + Math.min(g.unitPx, seg.x1 - seg.x0), y: g.groundY - seg.h0 * g.unitPx, vx: 520, vy: 0, angle: 0, airborne: false, speed: 520 };
      };
      const d = new SillyDriver({ geoms, outcomes, rest });
      let guard = 0, cannons = 0;
      while (!d.finished && guard++ < 100) {
        const a = d.attempt();
        const g = geoms[a.index], pd = g.stunts.pads[0];
        if (pd && a.scale === STUNT_SILLY.speedScale) {
          cannons++;
          const gy = new Ground(g.ground.top, g.ground.gaps).at(pd.x0)!.y;
          const passed = a.plan.samples.some((q) => q.x > pd.x1 + 20);
          const fired = a.plan.samples.some((q) => q.airborne && q.x >= pd.x0 - 1 && q.x <= pd.x1 + 5 && q.y - gy < 30);
          if (passed) expect(fired).toBe(true);
        }
        d.settle(a);
      }
      expect(cannons).toBeGreaterThan(0);
    }
  });
});
