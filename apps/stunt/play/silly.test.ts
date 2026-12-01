import { describe, expect, it } from 'vitest';
import { generateTrack } from '../logic/generator';
import { panelGeometry } from '../logic/geometry';
import { PROBLEM_KINDS } from '../logic/problems';
import { SillyDriver } from '../logic/silly';
import { SillyPlayback } from './silly';

describe('SillyPlayback', () => {
  it('plays a track to the end and reports done once', () => {
    const track = generateTrack(2, 'mid', { tricks: 3, independent: false });
    const outcomes = track.panels.map(({ problem }) => PROBLEM_KINDS[problem.ask].evaluate(problem, PROBLEM_KINDS[problem.ask].correct(problem)));
    const geoms: ReturnType<typeof panelGeometry>[] = [];
    track.panels.forEach((p, i) => { geoms[i] = panelGeometry(p, outcomes[i].rampDelta, { originX: i ? geoms[i - 1].nextOriginX : 0, groundY: 0, maxHeight: track.maxHeight, minHeight: track.minHeight }); });
    const rest = (i: number) => { const g = geoms[i], s = g.segments[0]; return { x: s.x0 + g.unitPx, y: g.groundY - s.h0 * g.unitPx, vx: 520, vy: 0, angle: 0, airborne: false, speed: 520 }; };
    const pb = new SillyPlayback(new SillyDriver({ geoms, outcomes, rest }));
    let done = 0, legs = 0, ticks = 0;
    while (!done && ticks++ < 20000) {
      const st = pb.tick(1 / 30);
      expect(Number.isFinite(st.sample.x + st.sample.y)).toBe(true);
      for (const e of st.events) { if (e.kind === 'done') done++; if (e.kind === 'leg') legs++; }
    }
    expect(done).toBe(1);
    expect(legs).toBe(track.panels.length - 1);
  });
});
