import { describe, expect, it } from 'vitest';
import { STUNT, STUNT_GEOM } from '../config';
import { LEVEL_IDS, type Panel, type PanelGeometry } from '../core/types';
import { FEATURE_GEOM } from './features';
import { generateTrack } from './generator';
import landingJson from './landingTable.json';
import { fixedMathLen, landingEntry, landingEntryKey, landingTableFills, landingTasks, loadLandingEntries, panelGeometry, planLayout, resetLandingTables } from './geometry';
import { Ground } from './run';
import { gateShape } from './styles';
import { mkPanel, panelCases, STYLES } from './panelFixtures';

const at = { originX: 1000, groundY: 3000, maxHeight: 20 };

function check(panel: Panel, g: PanelGeometry): void {
  const s = g.segments;
  expect(s[0].kind).toBe('entry');
  const gs = gateShape(g.unitPx);
  expect(s[0].x0).toBeCloseTo(g.entryWallX + (panel.index > 0 ? gs.landDx - gs.wallDx : g.wallThick), 6);
  expect(s.filter((x) => x.kind === 'math').length).toBe(1);
  expect(s[s.length - 1].kind).toBe('exit');
  const mi = s.findIndex((x) => x.kind === 'math');
  expect(mi).toBe(1 + panel.mathAt); // the transition sits between tricks
  for (let i = 1; i < s.length; i++) { expect(s[i].x0).toBeCloseTo(s[i - 1].x1, 6); expect(s[i].h0).toBe(s[i - 1].h1); }
  s.filter((x) => x.kind === 'feature').forEach((f, i) => {
    expect(f.feature).toBe(panel.features[i]);
    expect(f.h0).toBe(f.h1);
    expect(f.x1 - f.x0).toBeGreaterThanOrEqual(FEATURE_GEOM[f.feature!].length - 1e-6);
  });
  // Exactly two baselines: tricks before the math at start height, after it at the result height.
  s.forEach((x, i) => { if (x.kind === 'feature') expect(x.h0).toBe(i < mi ? s[0].h0 : s[mi].h1); });
  const exit = s[s.length - 1];
  expect(exit.x1).toBe(g.exitWallX);
  expect(exit.h0).toBe(s[mi].h1);
  expect(g.nextOriginX).toBe(g.exitWallX);
  expect(g.width).toBeCloseTo(g.exitWallX + g.wallThick - g.originX, 6);
  expect(g.openingPx).toBe(STUNT.openingUnits * g.unitPx);
  expect(g.gate).toBeDefined();
  expect(g.stunts.kicks[g.stunts.kicks.length - 1].x1).toBeCloseTo(g.gate!.lipX, 6);
  expect(g.mathLabel).toBeDefined();
  expect(!!g.handover).toBe(panel.index > 0);
  for (let i = 1; i < g.ground.top.length; i++) expect(g.ground.top[i].x).toBeGreaterThanOrEqual(g.ground.top[i - 1].x);
  expect(g.ground.top[0].x).toBe(s[0].x0);
  expect(g.ground.top[g.ground.top.length - 1].x).toBeCloseTo(g.gate!.lipX + gs.landDx - gs.lipDx + STUNT_GEOM.gjSettle, 6);
}

describe('panelGeometry', () => {
  it('segments are contiguous, the transition sits between tricks, every panel ends in a gate jump', () => {
    let n = 0;
    for (const p of panelCases()) {
      const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      check(p, g);
      n++;
    }
    expect(n).toBeGreaterThan(80);
  });

  it('the ground is continuous: no vertical steps outside pits (no unplanned bump where pieces meet)', () => {
    for (const p of panelCases()) {
      const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      const t = g.ground.top;
      for (let i = 1; i < t.length; i++) {
        const a = t[i - 1], b = t[i];
        if (g.ground.gaps.some(([g0, g1]) => a.x >= g0 - 1e-6 && b.x <= g1 + 1e-6)) continue;
        if (Math.abs(b.y - a.y) > 2 && b.x - a.x < 1) throw new Error(`step at x=${a.x} (${p.style} ${p.features.join(',')} mathAt ${p.mathAt})`);
      }
    }
  });

  it('only the transition changes height: ground outside the math segment stays within 0.75 units of its baseline (pits excluded)', () => {
    for (const p of panelCases()) {
      const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      for (const seg of g.segments) {
        if (seg.kind === 'math') continue;
        const base = g.groundY - seg.h0 * g.unitPx;
        for (const q of g.ground.top) {
          if (q.x < seg.x0 || q.x > seg.x1) continue;
          if (g.ground.gaps.some(([a, b]) => q.x > a && q.x < b)) continue;
          // The gate kicker is the one exception inside the exit segment.
          if (seg.kind === 'exit' && q.x > g.gate!.lipX - 400) continue;
          expect(Math.abs(q.y - base)).toBeLessThanOrEqual(STUNT_GEOM.trickMaxUnits * g.unitPx + 1e-6);
        }
      }
    }
  });

  it('gates are shared: the next panel catches the flight after a pit and preserves the hand-over plane', () => {
    const gs = gateShape(STUNT.unitPx);
    const a = mkPanel(0, 6, 9, 'jump', ['hill', 'loop', 'kicker']);
    const ga = panelGeometry(a, 3, at);
    const b = mkPanel(1, 9, 4, 'curve', ['kicker', 'snow', 'bumps']);
    const gb = panelGeometry(b, -5, { ...at, originX: ga.nextOriginX });
    expect(gb.entryWallX).toBe(ga.exitWallX);
    expect(gb.segments[0].x0).toBeCloseTo(ga.exitWallX + ga.wallThick + gs.landDx - gs.planeDx, 6);
    expect(gb.handover!.x).toBe(ga.exitWallX + ga.wallThick);
    expect(gb.segments[0].x1 - gb.segments[0].x0).toBeGreaterThanOrEqual(STUNT_GEOM.gjSettle);
    const landX = ga.gate!.lipX + gs.landDx - gs.lipDx;
    expect(ga.ground.gaps.at(-1)![0]).toBe(ga.gate!.lipX);
    expect(ga.ground.gaps.at(-1)![1]).toBeCloseTo(landX, 6);
    // The outgoing panel owns the chasm; the incoming panel begins its ground at touchdown.
    expect(gb.ground.gaps.some(([a, b]) => a <= gb.entryWallX && b >= landX)).toBe(false);
    expect(gb.ground.top[0].x).toBeCloseTo(landX, 6);
    expect(ga.ground.top.at(-1)!.y).toBe(gb.ground.top[0].y); // tangent settle profile ends at entry ground height
    // Panel 0 has no incoming jump: a short run-in.
    expect(ga.segments[0].x1 - ga.segments[0].x0).toBe(STUNT_GEOM.runIn);
  });

  it('every generated chasm extends equally far from both faces of its shared gate', () => {
    const gs = gateShape(STUNT.unitPx);
    for (const level of LEVEL_IDS) for (let seed = 1; seed <= 12; seed++) {
      const track = generateTrack(seed, level);
      let originX = 0;
      for (const p of track.panels) {
        const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, { ...at, originX, minHeight: track.minHeight, maxHeight: track.maxHeight });
        const landX = g.gate!.lipX + gs.landDx - gs.lipDx;
        const [lip, bank] = g.ground.gaps.at(-1)!;
        expect(lip).toBe(g.gate!.lipX);
        expect(bank).toBeCloseTo(landX, 6);
        const before = g.exitWallX - lip;
        const after = bank - (g.exitWallX + g.wallThick);
        expect(after).toBeCloseTo(before, 6);
        expect(after).toBeGreaterThan(2 * g.wallThick);
        const ground = new Ground(g.ground.top, g.ground.gaps);
        for (const x of [g.exitWallX - 1, g.exitWallX + g.wallThick / 2, g.exitWallX + g.wallThick + 1]) {
          expect(ground.at(x)).toBeNull();
        }
        const end = g.ground.top.at(-1)!;
        expect(end.x).toBeCloseTo(landX + STUNT_GEOM.gjSettle, 5);
        expect(end.y).toBeCloseTo(at.groundY - p.problem.eq.result * g.unitPx, 5);
        originX = g.nextOriginX;
      }
    }
  });

  it('panels are exactly as long as their pieces (no packing to a fixed width)', () => {
    const g = panelGeometry(mkPanel(0, 6, 7, 'curve', ['snow', 'snow']), 1, at);
    expect(g.width).toBeLessThan(STUNT_GEOM.panelWidth);
    const g3 = panelGeometry(mkPanel(0, 6, 7, 'curve', ['snow', 'snow', 'snow']), 1, at);
    expect(g3.width - g.width).toBeGreaterThan(300);
  });

  it('clamps drawing to the track heights', () => {
    const p = mkPanel(0, 5, 8, 'curve', ['snow']);
    expect(panelGeometry(p, 50, { ...at, maxHeight: 9 }).segments.find((x) => x.kind === 'math')!.h1).toBe(9);
    expect(panelGeometry(p, -50, { ...at, maxHeight: 9 }).segments.find((x) => x.kind === 'math')!.h1).toBe(1);
  });
});

describe('live-ramp panels keep their layout', () => {
  for (const style of STYLES) for (const [s, r] of [[6, 9], [14, 8], [3, 4], [18, 20]] as [number, number][]) {
    it(`${style} ${s}->${r}: exit wall, next origin and every trick after the transition stay put for every operand`, () => {
      const p = mkPanel(1, s, r, style, ['kicker', 'hill', 'bumps'], 1, 'operand');
      const op = r >= s ? 1 : -1;
      const deltas: number[] = [];
      for (let n = 1; n <= 20; n++) { const h = s + op * n; if (h >= 1 && h <= 20) deltas.push(op * n); }
      const sig = deltas.map((d) => {
        const g = panelGeometry(p, d, at);
        return JSON.stringify([
          g.exitWallX, g.nextOriginX, g.width, g.ground.gaps.at(-1), g.ground.top.at(-1),
          g.segments.filter((x) => x.kind === 'feature' || x.kind === 'exit').map((x) => [x.x0, x.x1]),
        ]);
      });
      expect(new Set(sig).size).toBe(1);
      // ...and the math segment's end height follows the player's operand.
      const g = panelGeometry(p, deltas[deltas.length - 1], at);
      expect(g.segments.find((x) => x.kind === 'math')!.h1).toBe(s + deltas[deltas.length - 1]);
    });
  }
  it('changing the operator moves the approach without moving the gate or far bank', () => {
    const p = mkPanel(1, 6, 9, 'jump', ['snow']);
    p.problem.ask = 'operator';
    p.problem.initial = { kind: 'operator', op: '-' };
    const plus = panelGeometry(p, 3, at);
    const minus = panelGeometry(p, -3, at);
    expect(plus.exitWallX).toBe(minus.exitWallX);
    expect(plus.ground.gaps.at(-1)).toEqual(minus.ground.gaps.at(-1));
    expect(plus.ground.top.at(-1)).toEqual(minus.ground.top.at(-1));
    expect(plus.gate!.lipY).toBeLessThan(minus.gate!.lipY);
  });
  it('fixedMathLen is undefined for result panels and covers every choice otherwise', () => {
    expect(fixedMathLen(mkPanel(0, 5, 8, 'jump', ['snow']))).toBeUndefined();
    const p = mkPanel(0, 5, 8, 'jump', ['snow'], 1, 'operand');
    expect(fixedMathLen(p)).toBeGreaterThanOrEqual(9 * STUNT_GEOM.jumpGapPerUnit + STUNT_GEOM.jumpKicker);
  });
});

describe('precomputed landing table', () => {
  const seeds = [1, 2, 3, 7, 42];
  const generated = () => LEVEL_IDS.flatMap((level) => seeds.map((seed) => generateTrack(seed, level)));
  const planned = () => [...panelCases()].map((p) => planLayout(p, at));
  const entries = landingJson.entries as Record<string, number>;

  it('the JSON-loaded table gives the same tracks and layouts as the lazy fill, and fills nothing more', () => {
    resetLandingTables();
    const lazyTracks = JSON.stringify(generated());
    const lazyLayouts = JSON.stringify(planned());
    resetLandingTables();
    loadLandingEntries(STUNT.unitPx, entries);
    const loaded = landingTableFills();
    expect(JSON.stringify(generated())).toBe(lazyTracks);
    expect(JSON.stringify(planned())).toBe(lazyLayouts);
    expect(landingTableFills()).toBe(loaded);
  }, 120_000);

  it('landingTable.json has exactly the planner keys and matches a fresh computation (sampled)', () => {
    const tasks = landingTasks(STUNT.unitPx);
    if (landingJson.unitPx !== STUNT.unitPx || Object.keys(entries).length !== tasks.length) {
      throw new Error(`landingTable.json has ${Object.keys(entries).length} entries for unitPx ${landingJson.unitPx}, expected ${tasks.length} for ${STUNT.unitPx}: run npm run stunt:table`);
    }
    tasks.forEach((task, i) => {
      if (i % 8) return;
      const key = landingEntryKey(task);
      const fresh = landingEntry(task, STUNT.unitPx);
      if (entries[key] !== fresh) {
        throw new Error(`landingTable.json entry ${key} is ${entries[key]} but recomputes to ${fresh}: run npm run stunt:table`);
      }
    });
  }, 60_000);
});
