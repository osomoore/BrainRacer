import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import type { FeatureId, PathSample } from '../core/types';
import { FEATURE_GEOM, wireDip } from './features';
import { panelGeometry } from './geometry';
import { mkPanel } from './panelFixtures';
import { simulate } from './run';

const IDS = Object.keys(FEATURE_GEOM) as FeatureId[];

describe('stunt features', () => {
  for (const id of IDS) {
    it(`${id}: ground starts and ends at the base height, x increasing, gaps inside`, () => {
      const fg = FEATURE_GEOM[id];
      const sh = fg.shape(1000, 500, STUNT.unitPx);
      expect(sh.pts[0]).toEqual({ x: 1000, y: 500 });
      expect(sh.pts[sh.pts.length - 1]).toEqual({ x: 1000 + fg.length, y: 500 });
      for (let i = 1; i < sh.pts.length; i++) expect(sh.pts[i].x).toBeGreaterThanOrEqual(sh.pts[i - 1].x);
      for (const [a, b] of sh.gaps) { expect(a).toBeGreaterThan(1000); expect(b).toBeLessThan(1000 + fg.length); expect(b).toBeGreaterThan(a); }
      if (sh.kick) expect(Number.isFinite(sh.kick.speed)).toBe(true);
    });
    it(`${id}: tricks are math-neutral: ground stays within ${STUNT_GEOM.trickMaxUnits} unit of the baseline (pits excluded)`, () => {
      const sh = FEATURE_GEOM[id].shape(1000, 500, STUNT.unitPx);
      const lim = STUNT_GEOM.trickMaxUnits * STUNT.unitPx + 1e-6;
      for (const p of sh.pts) {
        if (sh.gaps.some(([a, b]) => p.x > a && p.x < b)) continue;
        expect(Math.abs(p.y - 500)).toBeLessThanOrEqual(lim);
      }
    });
    it(`${id}: no vertical steps in the ground`, () => {
      const sh = FEATURE_GEOM[id].shape(1000, 500, STUNT.unitPx);
      for (let i = 1; i < sh.pts.length; i++) {
        const a = sh.pts[i - 1], b = sh.pts[i];
        if (sh.gaps.some(([g0, g1]) => a.x >= g0 - 1e-6 && b.x <= g1 + 1e-6)) continue;
        expect(!(Math.abs(b.y - a.y) > 2 && b.x - a.x < 1)).toBe(true);
      }
    });
  }
  it('hoops sit in the air above the ground', () => {
    const sh = FEATURE_GEOM.hoops.shape(0, 500, STUNT.unitPx);
    expect(sh.hoops?.length).toBeGreaterThan(0);
    for (const h of sh.hoops!) expect(h.y).toBeLessThan(500 - STUNT.unitPx);
  });
  it('moguls provide a grounded roll between the two jumps', () => {
    const panel = mkPanel(0, 5, 5, 'curve', ['bumps']);
    const geom = panelGeometry(panel, 0, { originX: 0, groundY: 0, maxHeight: 10 });
    const { samples } = simulate(geom, { pass: true, opening: 5, arrival: 5, rampDelta: 0 });
    const segment = geom.segments.find((s) => s.feature === 'bumps')!;
    const hops = samples.filter((s, i) => s.x >= segment.x0 && s.x < segment.x1 && s.airborne && !samples[i - 1]?.airborne);
    expect(hops).toHaveLength(2);
    const land = samples.find((s) => s.x > hops[0].x && !s.airborne)!;
    expect(hops[1].x - land.x).toBeGreaterThanOrEqual(STUNT_GEOM.recoverPx);
  });
  for (const id of ['hill', 'kicker', 'hoops', 'gap', 'bounce', 'bumps'] as const) {
    it(`${id}: the car gets sustained air in the simulated run`, () => {
      const panel = mkPanel(0, 5, 5, 'curve', [id]);
      const geom = panelGeometry(panel, 0, { originX: 0, groundY: 0, maxHeight: 10 });
      const { samples } = simulate(geom, { pass: true, opening: 5, arrival: 5, rampDelta: 0 });
      const segment = geom.segments.find((s) => s.feature === id)!;
      const flights: PathSample[][] = [];
      samples.forEach((s, i) => {
        if (!s.airborne || s.x < segment.x0 || s.x >= segment.x1) return;
        if (!samples[i - 1]?.airborne) flights.push([]);
        flights.at(-1)?.push(s);
      });
      expect(flights).toHaveLength(id === 'bumps' ? 2 : 1);
      for (const flight of flights) {
        expect(flight.at(-1)!.t - flight[0].t).toBeGreaterThanOrEqual(STUNT_GEOM.trickMinAirSec);
        expect(flight[0].y - Math.min(...flight.map((s) => s.y))).toBeGreaterThanOrEqual(STUNT_GEOM.trickMinAirPx);
      }
      for (const hoop of geom.stunts.hoops) {
        const crossing = flights[0].find((s) => s.x >= hoop.x)!;
        const carCenter = crossing.y - STUNT.carFitUnits * geom.unitPx * 0.55;
        expect(Math.abs(carCenter - hoop.y)).toBeLessThan(15);
      }
    });
  }
});

describe('round 3 tricks', () => {
  const at = { originX: 0, groundY: 0, maxHeight: 10 };
  const run = (id: FeatureId) => {
    const geom = panelGeometry(mkPanel(0, 5, 5, 'curve', [id]), 0, at);
    return { geom, plan: simulate(geom, { pass: true, opening: 5, arrival: 5, rampDelta: 0 }) };
  };
  it('flip ramp: one full backflip in the air, level on landing', () => {
    const { geom, plan } = run('flip');
    expect(geom.stunts.flips).toHaveLength(1);
    const spins = plan.samples.filter((s) => s.spin !== undefined);
    expect(spins.length).toBeGreaterThan(5);
    expect(Math.min(...spins.map((s) => s.spin!))).toBeCloseTo(-2 * Math.PI, 5);
    expect(spins.every((s, i) => i === 0 || s.spin! <= spins[i - 1].spin! + 1e-9)).toBe(true);
    const land = plan.samples.find((s) => !s.airborne && s.x > geom.stunts.flips![0].lipX && s.spin !== undefined)!;
    expect(land.spin).toBeCloseTo(-2 * Math.PI, 5);
  });
  it('wire: the path dips smoothly, deepest mid-span, with post positions exposed', () => {
    const { geom, plan } = run('wire');
    const w = geom.stunts.wires![0];
    expect(w.postL.y).toBe(w.baseY);
    expect(w.postR.y).toBe(w.baseY);
    const mid = plan.samples.reduce((a, s) => s.x >= w.x0 && s.x <= w.x1 && s.y > a.y ? s : a, plan.samples[0]);
    expect(mid.y - w.baseY).toBeGreaterThan(w.depth * 0.85);
    expect(Math.abs(mid.x - (w.x0 + w.x1) / 2)).toBeLessThan((w.x1 - w.x0) * 0.2);
    expect(wireDip(0)).toBe(0);
    expect(wireDip(0.5)).toBe(1);
  });
  it('loop: slower at the top than at the bottom', () => {
    const { geom, plan } = run('loop');
    const lp = geom.stunts.loops[0];
    const ring = plan.samples.filter((s) => s.x > lp.x - lp.r - 1 && s.x < lp.x + lp.r + 1 && s.y < lp.y - 5);
    const top = ring.reduce((a, s) => s.y < a.y ? s : a, ring[0]);
    const iT = plan.samples.indexOf(top);
    const v = (i: number) => Math.hypot(plan.samples[i + 1].x - plan.samples[i - 1].x, plan.samples[i + 1].y - plan.samples[i - 1].y) / (plan.samples[i + 1].t - plan.samples[i - 1].t);
    const iB = plan.samples.indexOf(ring[2]);
    expect(v(iT)).toBeLessThan(v(iB) * 0.8);
  });
  it('splash: the pool exposes its entry point', () => {
    const { geom } = run('water');
    const p = geom.stunts.pools[0];
    expect(p.entryX).toBeGreaterThan(p.x0);
    expect(p.entryX).toBeLessThan(p.x1);
  });
});
