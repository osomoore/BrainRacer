import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import type { FeatureId, PathSample } from '../core/types';
import { FEATURE_GEOM } from './features';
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
