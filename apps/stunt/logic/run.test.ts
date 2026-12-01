import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM, STUNT_SILLY } from '../config';
import type { Panel, PanelGeometry, RunPlan, StyleId } from '../core/types';
import { gateShape } from './styles';
import { mkPanel, panelCases } from './panelFixtures';
import { panelGeometry } from './geometry';
import { carHalfLen, Ground, planRun, simulate } from './run';

const at = { originX: 0, groundY: 0, maxHeight: 20 };
const passOut = (p: Panel) => ({ pass: true, arrival: p.problem.eq.result, opening: p.problem.eq.result, rampDelta: p.problem.eq.result - p.problem.eq.start });

function legOf(p: Panel, origin = 0, opts = {}): { geom: PanelGeometry; plan: RunPlan } {
  const geom = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, { ...at, originX: origin });
  return { geom, plan: simulate(geom, passOut(p), opts) };
}

describe('run sim: one leg', () => {
  it('never sinks into the ground, never teleports, lands softly, ends airborne at the hand-over plane', () => {
    let n = 0;
    for (const p of panelCases()) {
      const { geom, plan } = legOf(p);
      const ground = new Ground(geom.ground.top, geom.ground.gaps);
      const half = carHalfLen(geom), w = half * STUNT_GEOM.wheelFrac;
      const s = plan.samples;
      const tag = `${p.style} ${p.problem.eq.start}->${p.problem.eq.result} ${p.features.join(',')} mathAt ${p.mathAt}`;
      for (let i = 0; i < s.length; i++) {
        const q = s[i];
        if (i) {
          expect(q.t).toBeGreaterThanOrEqual(s[i - 1].t);
          if (Math.hypot(q.x - s[i - 1].x, q.y - s[i - 1].y) >= 80) throw new Error(`teleport at x=${q.x} (${tag})`);
        }
        const g = ground.at(q.x);
        // Loops ride a ring above the ground; everything else stays on or above it.
        if (g && q.y > g.y + 2) throw new Error(`car buried ${(q.y - g.y).toFixed(1)}px at x=${q.x.toFixed(0)} (${tag})`);
        if ((q.land ?? 0) > 0.45) throw new Error(`hard landing ${q.land} at x=${q.x.toFixed(0)} (${tag})`);
        // Wheels right after touching down are not dug in either.
        if (i > 0 && !q.airborne && s.slice(Math.max(0, i - 3), i).some((r) => r.airborne)) {
          for (const o of [w, -w]) {
            const wx = q.x + o * Math.cos(q.angle), wy = q.y + o * Math.sin(q.angle);
            const gw = ground.at(wx);
            if (gw && wy > gw.y + 7) throw new Error(`wheel buried ${(wy - gw.y).toFixed(1)}px at x=${q.x.toFixed(0)} (${tag})`);
          }
        }
      }
      const last = plan.exit!;
      expect(last).toBeDefined();
      expect(last.x).toBeCloseTo(geom.exitWallX + geom.wallThick, 3);
      if (!last.airborne) throw new Error(`grounded at the hand-over (${tag})`);
      expect(s[s.length - 1].x).toBeCloseTo(last.x, 3);
      n++;
    }
    expect(n).toBeGreaterThan(80);
  });

  it('is back on its wheels before every next piece and the gate kicker (planned landing runs)', () => {
    for (const p of panelCases()) {
      const { geom, plan } = legOf(p);
      const kick = geom.stunts.kicks[geom.stunts.kicks.length - 1];
      const nexts = geom.segments.slice(2).map((x) => x.x0).concat(kick.x0);
      for (const x of nexts) {
        const near = plan.samples.filter((q) => q.x > x - STUNT_GEOM.recoverPx + 5 && q.x < x);
        for (const q of near) if (q.airborne && !geom.stunts.loops.length) throw new Error(`airborne ${x - q.x}px before a piece (${p.style} ${p.features.join(',')} mathAt ${p.mathAt})`);
      }
    }
  });

  it('the gate jump: through the opening a little above its floor, same for every height', () => {
    const gs = gateShape(STUNT.unitPx);
    for (const [s, r] of [[3, 9], [14, 5], [8, 8]]) {
      const p = mkPanel(0, s, r, 'curve', ['snow', 'snow']);
      const { geom, plan } = legOf(p);
      const floorY = -r * geom.unitPx;
      const mid = geom.exitWallX + geom.wallThick / 2;
      const k = plan.samples.findIndex((q) => q.x >= mid);
      const a = plan.samples[k - 1], b = plan.samples[k];
      const y = a.y + ((b.y - a.y) * (mid - a.x)) / (b.x - a.x);
      expect(a.airborne && b.airborne).toBe(true);
      expect(y).toBeLessThan(floorY);
      expect(y).toBeGreaterThan(floorY - 0.5 * geom.unitPx);
      expect(plan.exit!.y - floorY).toBeCloseTo(gs.planeY, 0);
    }
  });

  it('wrong openings on either side of the answer still cause a wall hit', () => {
    for (const style of ['curve', 'jump', 'booster', 'bouncer', 'cannon'] as StyleId[]) {
      const p = mkPanel(1, 6, 9, style, ['kicker', 'snow']);
      const geom = panelGeometry(p, 3, { ...at });
      for (const opening of [4, 15]) {
        const plan = planRun(p, geom, { kind: 'number', value: opening });
        expect(plan.impact!.x).toBeCloseTo(geom.exitWallX, 0);
        expect(plan.exit).toBeUndefined();
        const hit = plan.samples[plan.samples.length - 1];
        expect(hit.y).toBeLessThan(-9 * geom.unitPx + 1); // at or above the arrival floor
        expect(hit.y).toBeGreaterThan(-9 * geom.unitPx - 1.5 * geom.unitPx);
      }
    }
  });

  it('a correct shared-gate flight lands on the next panel after the gap', () => {
    const first = mkPanel(0, 6, 9, 'jump', ['snow']);
    const a = panelGeometry(first, 3, at);
    const passed = planRun(first, a, { kind: 'number', value: 9 });
    expect(passed.exit).toBeDefined();
    const next = mkPanel(1, 9, 7, 'curve', ['snow']);
    const b = panelGeometry(next, -2, { ...at, originX: a.nextOriginX });
    const plan = simulate(b, passOut(next), { startState: passed.exit });
    const landingX = b.segments[0].x0;
    const landing = plan.samples.find((q) => !q.airborne && q.x >= landingX - 1e-6);
    expect(landing).toBeDefined();
    expect(landing!.x).toBeGreaterThanOrEqual(landingX - 1e-6);
    expect(b.segments[0].x1 - landing!.x).toBeGreaterThanOrEqual(STUNT_GEOM.recoverPx);
    expect(new Ground(b.ground.top, b.ground.gaps).at(landingX)!.y).toBeCloseTo(-9 * b.unitPx, 6);
    expect(landing!.land ?? 0).toBeLessThan(0.1);
    const settled = plan.samples.find((q) => !q.airborne && q.x >= landingX + STUNT_GEOM.gjSettle);
    expect(settled).toBeDefined();
    expect(settled!.y).toBeCloseTo(-9 * b.unitPx, 0);
    expect(plan.samples.filter((q) => q.x >= landing!.x && q.x <= settled!.x).every((q) => !q.airborne)).toBe(true);
  });

  it('wrong operands: the car rides the player\'s ramp and still reaches the wall at its arrival height', () => {
    for (const style of ['curve', 'jump', 'booster', 'bouncer', 'cannon'] as StyleId[]) {
      const p = mkPanel(1, 8, 12, style, ['kicker', 'snow'], 1, 'operand');
      for (const d of [-7, -1, 1, 4, 8, 12]) {
        const geom = panelGeometry(p, d, at);
        const plan = simulate(geom, { pass: false, arrival: 8 + d, opening: 12, rampDelta: d });
        expect(plan.impact).toBeDefined();
        expect(plan.impact!.x).toBeCloseTo(geom.exitWallX, 0);
        const hit = plan.samples[plan.samples.length - 1];
        expect(hit.y).toBeLessThan(-(8 + d) * geom.unitPx + 1);
        expect(hit.y).toBeGreaterThan(-(8 + d) * geom.unitPx - 1.5 * geom.unitPx);
      }
    }
  });
});

describe('big drops and climbs: no ground penetration (−9..+9)', () => {
  for (const style of ['curve', 'jump', 'booster', 'bouncer', 'cannon'] as StyleId[]) {
    it(`${style}: every sample stays on or above the ground, wheels never dug in on landing`, () => {
      for (let d = -9; d <= 9; d++) {
        const s = d >= 0 ? 4 : 14;
        const p = mkPanel(1, s, s + d, style, ['kicker', 'snow', 'hill'], 2);
        const { geom, plan } = legOf(p);
        const ground = new Ground(geom.ground.top, geom.ground.gaps);
        const w = carHalfLen(geom) * STUNT_GEOM.wheelFrac;
        plan.samples.forEach((q, i) => {
          const g = ground.at(q.x);
          if (g) expect(q.y).toBeLessThanOrEqual(g.y + 2);
          if (i > 0 && !q.airborne && plan.samples[i - 1].airborne) {
            for (const o of [w, -w]) {
              const gw = ground.at(q.x + o * Math.cos(q.angle));
              if (gw) expect(q.y + o * Math.sin(q.angle)).toBeLessThanOrEqual(gw.y + 7);
            }
          }
        });
      }
    });
  }
});

describe('chained legs through shared gates', () => {
  // (A loop rides a ring, so x goes back and forth inside it: the chain uses loop-free tricks.)
  it('5 panels: x increases monotonically and position and velocity are continuous at every hand-over', () => {
    const specs: [number, number, StyleId][] = [[6, 11, 'booster'], [11, 4, 'jump'], [4, 9, 'bouncer'], [9, 8, 'curve'], [8, 15, 'jump']];
    let origin = 0;
    let state: RunPlan['exit'];
    let lastX = -Infinity;
    const planes: number[] = [];
    specs.forEach(([s, r, style], i) => {
      const p = mkPanel(i, s, r, style, i % 2 ? ['hill', 'hoops'] : ['bumps', 'gap', 'water'], i % 3);
      const geom = panelGeometry(p, r - s, { ...at, originX: origin });
      const final = i === specs.length - 1;
      const plan = simulate(geom, passOut(p), { startState: state, final });
      if (state) {
        // The leg starts exactly where the last one ended.
        expect(plan.samples[0].x).toBeCloseTo(state.x, 6);
        expect(plan.samples[0].y).toBeCloseTo(state.y, 6);
        expect(state.x).toBeCloseTo(geom.originX + geom.wallThick, 3);
      }
      for (const q of plan.samples) { expect(q.x).toBeGreaterThanOrEqual(lastX - 1e-9); lastX = q.x; }
      if (!final) {
        expect(plan.exit).toBeDefined();
        planes.push(geom.exitWallX + geom.wallThick);
        // The previous leg's end state is the next leg's synthetic default (same flight, same place), so the two agree.
        const next = panelGeometry(mkPanel(i + 1, r, 5, 'curve', ['snow']), 5 - r, { ...at, originX: geom.nextOriginX });
        expect(next.handover!.x).toBeCloseTo(plan.exit!.x, 3);
        expect(next.handover!.y).toBeCloseTo(plan.exit!.y, 0);
        expect(next.handover!.vx).toBeCloseTo(plan.exit!.vx, 0);
        expect(next.handover!.vy).toBeCloseTo(plan.exit!.vy, 0);
        state = plan.exit;
        origin = geom.nextOriginX;
      } else {
        // Finish run: lands on flat ground at the result height and rolls on.
        const end = plan.samples[plan.samples.length - 1];
        expect(end.airborne).toBe(false);
        expect(end.y).toBeCloseTo(-r * geom.unitPx, 0);
        expect(end.x).toBeGreaterThanOrEqual(geom.exitWallX + geom.wallThick + STUNT_GEOM.passRunOn - 1);
        expect(plan.exit).toBeUndefined();
      }
    });
    expect(planes.length).toBe(4);
  });

  it('a leg started without startState uses the shared-gate hand-over when the panel is not the first', () => {
    const p = mkPanel(2, 7, 7, 'curve', ['snow', 'snow']);
    const { geom, plan } = legOf(p);
    expect(plan.samples[0].x).toBeCloseTo(geom.handover!.x, 6);
    expect(plan.samples[0].airborne).toBe(true);
  });
});

describe('Silly: cannon climb', () => {
  it('fires the cannon at 2x and never pops up a tall rise in one grounded step', () => {
    for (const mathAt of [0, 1, 2]) {
      const p = mkPanel(1, 3, 15, 'cannon', [], mathAt);
      const geom = panelGeometry(p, 12, { ...at });
      const pd = geom.stunts.pads[0];
      expect(pd).toBeDefined();
      const plan = simulate(geom, passOut(p), { speedScale: STUNT_SILLY.speedScale, gateWall: true, loopCatch: true });
      const s = plan.samples;
      expect(s.some((q) => q.airborne && q.x >= pd.x0 && q.x <= pd.x1 + 400)).toBe(true);
      for (let i = 1; i < s.length; i++) {
        if (!s[i].airborne && !s[i - 1].airborne) expect(s[i - 1].y - s[i].y).toBeLessThan(STUNT_SILLY.wallRiseUnits * geom.unitPx + 1);
      }
    }
  });
});
