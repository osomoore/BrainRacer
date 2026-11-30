import { describe, expect, it } from 'vitest';
import { STUNT } from '../config';
import { LEVEL_IDS, type Panel } from '../core/types';
import { generateTrack } from './generator';
import { panelGeometry } from './geometry';
import { PROBLEM_KINDS } from './problems';
import { Ground, planRun } from './run';

function check(panel: Panel, maxHeight: number, right: boolean) {
  const p = panel.problem;
  const answer = right ? PROBLEM_KINDS[p.ask].correct(p) : p.initial;
  const out = PROBLEM_KINDS[p.ask].evaluate(p, answer);
  const geom = panelGeometry(panel, out.rampDelta, { originX: 0, groundY: 0, maxHeight });
  const plan = planRun(panel, geom, answer);
  const s = plan.samples;
  expect(plan.outcome.pass).toBe(right);
  for (let i = 1; i < s.length; i++) {
    expect(s[i].t).toBeGreaterThanOrEqual(s[i - 1].t);
    expect(Number.isFinite(s[i].x) && Number.isFinite(s[i].y)).toBe(true);
    expect(Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y)).toBeLessThan(80); // no teleports
  }
  const ground = new Ground(geom.ground.top, geom.ground.gaps);
  // Never sinks into the ground (or a gap's pit) except while looping (car above its baseline then).
  for (const q of s) { const g = ground.at(q.x); if (g) expect(q.y).toBeLessThan(g.y + 3); }
  const arrivalY = -Math.max(0, Math.min(maxHeight, out.arrival)) * geom.unitPx;
  const half = STUNT.carFitUnits * geom.unitPx * 1.4;
  if (panel.style === 'gatejump') {
    // Through the gate in the air: at the wall's middle the wheels are just above the arrival floor.
    const mid = geom.exitWallX + geom.wallThick / 2;
    if (right) {
      const k = s.findIndex((q) => q.x >= mid);
      const a = s[k - 1], b = s[k];
      const y = a.y + ((b.y - a.y) * (mid - a.x)) / (b.x - a.x); // wheel height exactly at the wall's middle
      expect(a.airborne && b.airborne).toBe(true);
      expect(y).toBeLessThan(arrivalY);
      expect(y).toBeGreaterThan(arrivalY - 0.5 * geom.unitPx);
      // ...and back on its wheels at the arrival height before the next panel.
      const nextStart = geom.nextOriginX + geom.wallThick + half;
      const land = s.filter((q) => q.x > nextStart - 100 && q.x <= nextStart);
      expect(land.length).toBeGreaterThan(0);
      for (const q of land) { expect(q.airborne).toBe(false); expect(q.y).toBeCloseTo(arrivalY, 1); }
      expect(s[s.length - 1].x).toBeGreaterThanOrEqual(nextStart - 1);
    } else expect(plan.impact!.x).toBeCloseTo(geom.exitWallX, 0);
  } else {
    // Approaching the gate the car is down on the exit platform at the arrival height.
    const near = s.filter((q) => q.x > geom.exitWallX - half - 120 && q.x < geom.exitWallX - half);
    expect(near.length).toBeGreaterThan(0);
    for (const q of near) { expect(q.airborne).toBe(false); expect(q.y).toBeCloseTo(arrivalY, 1); }
    if (right) expect(s[s.length - 1].x).toBeGreaterThan(geom.exitWallX + geom.wallThick);
    else expect(plan.impact!.x).toBeCloseTo(geom.exitWallX, 0);
  }
  // A loop is either ridden (the car turns upside down) or jumped clean over.
  for (const lp of geom.stunts.loops) {
    const ridden = s.some((q) => q.angle < -Math.PI);
    const over = s.some((q) => q.airborne && Math.abs(q.x - lp.x) < 60);
    expect(ridden || over).toBe(true);
  }
  expect(plan.duration).toBeLessThan(20);
}

describe('run sim', () => {
  for (const level of LEVEL_IDS) {
    it(`${level}: every panel lands on the platform and meets the gate (pass and crash)`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const track = generateTrack(seed, level);
        for (const panel of track.panels) { check(panel, track.maxHeight, true); check(panel, track.maxHeight, false); }
      }
    });
  }
  it('gets airborne somewhere on most tracks (it is a stunt course)', () => {
    let air = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const track = generateTrack(seed, 'medium');
      const panel = track.panels[0];
      const ans = PROBLEM_KINDS[panel.problem.ask].correct(panel.problem);
      const geom = panelGeometry(panel, PROBLEM_KINDS[panel.problem.ask].evaluate(panel.problem, ans).rampDelta, { originX: 0, groundY: 0, maxHeight: 19 });
      if (planRun(panel, geom, ans).samples.some((q) => q.airborne)) air++;
    }
    expect(air).toBeGreaterThan(14);
  });
});
