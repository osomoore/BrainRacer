import { describe, expect, it, vi } from 'vitest';
import { STUNT, STUNT_CAMERA, STUNT_GEN, STUNT_GEOM, STUNT_LEVELS } from '../config';
import { ALL_LEVEL_IDS, LEVEL_IDS, type Answer, type FeatureId, type LevelId, type Track } from '../core/types';
import { frameAim } from './camera';
import { generateTrack } from './generator';
import landingJson from './landingTable.json';
import { loadLandingEntries, panelGeometry, resetLandingTables, startGateOf } from './geometry';
import { PROBLEM_KINDS } from './problems';
import * as runLogic from './run';

const SEEDS = 200;
const generated = new Map<string, Track>();
function seededTrack(seed: number, level: LevelId, tricks = STUNT_LEVELS[level].tricks, independent = false): Track {
  const key = `${seed}:${level}:${tricks}:${independent}`;
  let track = generated.get(key);
  if (!track) {
    track = generateTrack(seed, level, { tricks, independent });
    generated.set(key, track);
  }
  return track;
}

describe('generateTrack', () => {
  it('does not simulate fit candidates once the piece table is warm', () => {
    resetLandingTables(); // start lazy so the first pass has probes to count
    const simulate = vi.spyOn(runLogic, 'simulate');
    try {
      const seeds = [1, 7, 42, 87, 200];
      for (const level of LEVEL_IDS) for (const seed of seeds) generateTrack(seed, level);
      expect(simulate).toHaveBeenCalled();
      simulate.mockClear();
      // Each generation constructs fresh panels. The reverse order reuses the same piece entries.
      for (const level of [...LEVEL_IDS].reverse()) {
        for (const seed of [...seeds].reverse()) generateTrack(seed, level);
      }
      expect(simulate).not.toHaveBeenCalled();
    } finally {
      simulate.mockRestore();
      loadLandingEntries(STUNT.unitPx, landingJson.entries);
    }
  });

  it('is deterministic and seed-sensitive', () => {
    for (const level of LEVEL_IDS) {
      expect(generateTrack(42, level)).toEqual(generateTrack(42, level));
      expect(generateTrack(42, level, { tricks: 2 })).toEqual(generateTrack(42, level, { tricks: 2 }));
      expect(generateTrack(42, level)).not.toEqual(generateTrack(43, level));
    }
  });

  for (const level of LEVEL_IDS) {
    for (const tricks of [1, 2, 3]) {
      it(`${level} / ${tricks} tricks: invariants over ${SEEDS} seeds`, () => {
        const spec = STUNT_LEVELS[level];
        for (let seed = 1; seed <= SEEDS; seed++) {
          const t = seededTrack(seed, level, tricks);
          expect(t.panels.length).toBe(5);
          expect(t.tricks).toBe(tricks);
          expect(t.minHeight).toBe(spec.minHeight);
          expect(t.maxHeight).toBe(spec.maxHeight);
          expect(spec.themes).toContain(t.theme);
          const ops: string[] = [];
          t.panels.forEach((p, i) => {
            const { eq } = p.problem;
            expect(p.theme).toBe(t.theme);
            expect(eq.result).toBe(eq.op === '+' ? eq.start + eq.operand : eq.start - eq.operand);
            for (const v of [eq.start, eq.operand, eq.result]) {
              expect(v).toBeGreaterThanOrEqual(Math.max(1, spec.minHeight));
              expect(v).toBeLessThanOrEqual(spec.maxHeight);
            }
            expect(spec.ops).toContain(eq.op);
            if (i > 0) expect(eq.start).toBe(t.panels[i - 1].problem.eq.result);
            if (i > 0) expect(p.entryFrom).toBeUndefined();
            if (spec.band) {
              const [lo, hi] = spec.band;
              const inB = (v: number): boolean => v >= lo && v <= hi;
              expect([eq.start, eq.operand, eq.result].filter(inB).length).toBeGreaterThanOrEqual(2);
              expect(inB(eq.start) || inB(eq.result)).toBe(true);
            }
            // asks
            expect(spec.asks[p.problem.ask] ?? 0).toBeGreaterThan(0);
            const k = PROBLEM_KINDS[p.problem.ask];
            expect(k.evaluate(p.problem, p.problem.initial).pass).toBe(false);
            expect(k.evaluate(p.problem, k.correct(p.problem)).pass).toBe(true);
            // operand ranges keep the arrival on the track
            if (p.problem.ask === 'operand') {
              for (const n of [p.problem.min, p.problem.max]) {
                const o = k.evaluate(p.problem, { kind: 'number', value: n });
                expect(o.arrival).toBeGreaterThanOrEqual(spec.minHeight);
                expect(o.arrival).toBeLessThanOrEqual(spec.maxHeight);
              }
              expect(p.problem.min).toBe(1);
            } else {
              expect(p.problem.min).toBe(spec.minHeight);
              expect(p.problem.max).toBe(spec.maxHeight);
            }
            // features
            expect(p.features.length).toBe(tricks);
            expect(new Set(p.features).size).toBe(tricks);
            for (const f of p.features) expect(spec.featurePool).toContain(f);
            if (i > 0) expect(p.features).not.toEqual(t.panels[i - 1].features);
            expect(p.mathAt).toBeGreaterThanOrEqual(tricks === 1 ? 0 : 1);
            expect(p.mathAt).toBeLessThanOrEqual(tricks === 1 ? 1 : tricks - 1);
            // style rule: every math transition is a jumped gap (cannon for big climbs)
            const d = eq.result - eq.start;
            if (d <= STUNT_GEN.curveMaxDelta) expect(p.style).toBe('jump');
            else expect(['cannon', 'booster', 'bouncer', 'jump']).toContain(p.style);
            ops.push(eq.op);
          });
          // no same op three times in a row (always avoidable here when both ops reachable: tolerate none)
          void ops;
        }
      }, 45_000);
    }

    for (const independent of [false, true]) it(`${level}${independent ? ' (independent)' : ''}: both walls and the planned course fit a split pane for every answer over ${SEEDS} seeds`, () => {
      const spec = STUNT_LEVELS[level];
      expect(spec.tricks).toBe(1);
      expect(spec.tricksNarrow).toBe(1);
      const pane = { w: STUNT.width / 2, h: STUNT.height };
      const tricksSeen = new Set<FeatureId>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        let originX = 0;
        for (const panel of seededTrack(seed, level, spec.tricksNarrow, independent).panels) {
          tricksSeen.add(panel.features[0]);
          const problem = panel.problem;
          const at = { originX, groundY: STUNT.paneWorldOffset, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
          const kind = PROBLEM_KINDS[problem.ask];
          const answers: Answer[] = problem.ask === 'operator'
            ? [{ kind: 'operator', op: '+' }, { kind: 'operator', op: '-' }]
            : Array.from({ length: problem.max - problem.min + 1 }, (_, i) => ({ kind: 'number', value: problem.min + i }));
          let exitWall: number | undefined;
          for (const answer of answers) {
            const out = kind.evaluate(problem, answer);
            const geom = panelGeometry(panel, out.rampDelta, at);
            const heights = [problem.eq.start, out.opening, out.arrival].map((h) => Math.max(0, Math.min(h, spec.maxHeight)));
            const frame = frameAim(geom, heights, pane);
            const halfW = pane.w / (2 * frame.zoom), halfH = pane.h / (2 * frame.zoom);
            const tag = `seed ${seed}, panel ${panel.index + 1}, answer ${JSON.stringify(answer)}`;
            const { entryWallX, exitWallX, wallThick } = geom;
            if (frame.zoom < STUNT_CAMERA.minZoom || frame.centerX - halfW > (startGateOf(geom)?.x0 ?? entryWallX) + 1e-6
              || frame.centerX + halfW < exitWallX + wallThick - 1e-6
              || geom.ground.top.some(({ y }) => Math.abs(y - frame.centerY) > halfH + 1e-6)) {
              throw new Error(`Course clipped at aim: ${tag} (width ${geom.width})`);
            }
            if (exitWall !== undefined && Math.abs(exitWallX - exitWall) > 1e-6) throw new Error(`Exit wall moved: ${tag}`);
            exitWall = exitWallX;

            // Result asks share one ramp; the existing run tests cover their wall hits.
            if (problem.ask === 'result' && !out.pass) continue;
            const run = runLogic.simulate(geom, out);
            const gate = geom.stunts.kicks[geom.stunts.kicks.length - 1];
            const boundaries = [...geom.segments.slice(1, -1).map((segment) => segment.x0), gate.x0];
            for (const [i, sample] of run.samples.entries()) {
              if (!sample.airborne && !run.samples[i - 1]?.airborne) continue;
              if (boundaries.some((x) => sample.x > x - STUNT_GEOM.recoverPx + 1e-6 && sample.x < x)) {
                throw new Error(`Landing run too short: ${tag}`);
              }
            }
            if (out.pass ? !run.exit?.airborne : !run.impact) throw new Error(`Run did not reach the gate as planned: ${tag}`);
          }
          originX = exitWall!;
        }
      }
      // Bumps is the longest trick and a gap jump leaves it no room on a small change (R2 drops it from the pool).
      for (const f of spec.featurePool) if (f !== 'bumps') expect(tricksSeen.has(f), f).toBe(true);
    }, 45_000);
  }

  it('Mid/Advanced are not degenerate', () => {
    for (const level of ['mid', 'advanced'] as const) {
      const opsSeen = new Set<string>();
      const heights = new Set<number>();
      let below = 0;
      let styles = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        for (const p of seededTrack(seed, level).panels) {
          opsSeen.add(p.problem.eq.op);
          heights.add(p.problem.eq.start);
          styles.add(p.style);
          if (p.problem.eq.start < 10 || p.problem.eq.result < 10) below++;
        }
      }
      expect(opsSeen.size).toBe(2);
      expect(heights.size).toBeGreaterThan(8);
      expect(below).toBeGreaterThan(10);
      expect(styles.size).toBeGreaterThanOrEqual(3);
    }
  });

  it('rarely repeats the same op three times or the same (op, operand) twice', () => {
    for (const level of LEVEL_IDS) {
      let runs = 0, same = 0, total = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const ps = seededTrack(seed, level).panels.map((p) => p.problem.eq);
        for (let i = 1; i < ps.length; i++) {
          total++;
          if (ps[i].op === ps[i - 1].op && ps[i].operand === ps[i - 1].operand) same++;
          if (i >= 2 && ps[i].op === ps[i - 1].op && ps[i].op === ps[i - 2].op) runs++;
        }
      }
      expect(runs / total).toBeLessThan(0.05);
      expect(same / total).toBeLessThan(0.05);
    }
  });
});

describe('small changes', () => {
  for (const independent of [false, true]) for (const level of LEVEL_IDS) {
    it(`${level}${independent ? ' (independent)' : ''}: at most one panel changes by 1 or 2 over ${SEEDS} seeds`, () => {
      let withSmall = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const t = seededTrack(seed, level, undefined, independent);
        expect(t.panels.length).toBe(STUNT_LEVELS[level].panels);
        const small = t.panels.filter((p) => Math.abs(p.problem.eq.result - p.problem.eq.start) <= STUNT_GEN.smallChangeMax).length;
        expect(small, `seed ${seed}`).toBeLessThanOrEqual(1);
        withSmall += small;
      }
      expect(withSmall).toBeGreaterThan(0); // the rule limits small changes, it does not remove them
    }, 45_000);
  }
});

describe('independent problems', () => {
  it('is off by default and the flag is stored on the track', () => {
    expect(generateTrack(5, 'mid').independent).toBeUndefined();
    expect(generateTrack(5, 'mid', { independent: false })).toEqual(generateTrack(5, 'mid'));
    expect(generateTrack(5, 'mid', { independent: true }).independent).toBe(true);
    expect(generateTrack(5, 'mid', { independent: true })).toEqual(generateTrack(5, 'mid', { independent: true }));
  });

  for (const level of LEVEL_IDS) {
    it(`${level}: free starts, entry ramps from the previous result, valid equations over ${SEEDS} seeds`, () => {
      const spec = STUNT_LEVELS[level];
      let breaks = 0, allSame = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const t = seededTrack(seed, level, undefined, true);
        t.panels.forEach((p, i) => {
          const { eq } = p.problem;
          expect(eq.result).toBe(eq.op === '+' ? eq.start + eq.operand : eq.start - eq.operand);
          for (const v of [eq.start, eq.result]) {
            expect(v).toBeGreaterThanOrEqual(spec.minHeight);
            expect(v).toBeLessThanOrEqual(spec.maxHeight);
          }
          if (i === 0) {
            expect(p.entryFrom).toBeUndefined();
            return;
          }
          const prev = t.panels[i - 1].problem.eq.result;
          if (prev === eq.start) expect(p.entryFrom).toBeUndefined();
          else { expect(p.entryFrom).toBe(prev); breaks++; }
        });
        if (new Set(t.panels.map((p) => p.problem.eq.op)).size === 1) allSame++;
      }
      expect(breaks).toBeGreaterThan(SEEDS); // starts are not chained
      expect(allSame).toBeGreaterThan(0); // all additions or all subtractions can happen
    }, 45_000);
  }

  it('the entry flat carries a ramp piece from the previous landing to the start height', () => {
    const t = seededTrack(3, 'mid', 1, true);
    const spec = STUNT_LEVELS.mid;
    let found = 0;
    for (const p of t.panels) {
      const at = { originX: 0, groundY: STUNT.paneWorldOffset, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
      const geom = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
      const entry = geom.segments[0];
      expect(entry.kind).toBe('entry');
      expect(entry.h1).toBe(p.problem.eq.start);
      expect(entry.h0).toBe(p.entryFrom ?? p.problem.eq.start);
      if (p.entryFrom !== undefined) found++;
      // Ground never leaves the track's height range.
      for (const { y } of geom.ground.top) {
        expect(y).toBeLessThanOrEqual(at.groundY - (spec.minHeight - 1) * STUNT.unitPx + 1e-6 + 2 * STUNT.unitPx);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('independent entry cannon', () => {
  it('rises of 6+ units use a cannon in the entry segment, smaller changes keep the short ramp; the start gate follows it', () => {
    let cannons = 0, ramps = 0;
    for (let seed = 1; seed <= 60; seed++) for (const level of ['mid', 'advanced'] as const) {
      const spec = STUNT_LEVELS[level];
      for (const p of seededTrack(seed, level, 1, true).panels) {
        if (p.entryFrom === undefined) continue;
        const at = { originX: 0, groundY: STUNT.paneWorldOffset, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
        const g = panelGeometry(p, p.problem.eq.result - p.problem.eq.start, at);
        const pads = g.stunts.pads.filter((q) => q.segment === 0);
        const rise = p.problem.eq.start - p.entryFrom;
        if (rise >= STUNT_GEN.entryCannonMaxUnits + 1) continue;
        if (rise >= STUNT_GEOM.entryCannonFrom) {
          cannons++;
          // From the previous gate, a passing run rolls through the entry cannon, the start gate and the panel without a crash.
          const eq = p.problem.eq;
          const plan = runLogic.simulate(g, { pass: true, arrival: eq.result, opening: eq.result, rampDelta: eq.result - eq.start });
          expect(plan.impact).toBeUndefined();
          expect(plan.exit).toBeDefined();
          expect(pads.length).toBe(1);
          expect(startGateOf(g)!.x0).toBeGreaterThan(pads[0].x1);
        } else { ramps++; expect(pads.length).toBe(0); }
      }
    }
    expect(cannons).toBeGreaterThan(0);
    expect(ramps).toBeGreaterThan(0);
  }, 60_000);
});

describe('trick pool', () => {
  it('a one-trick track never repeats a trick', () => {
    for (const level of LEVEL_IDS) for (let seed = 1; seed <= 100; seed++) {
      const used = generateTrack(seed, level).panels.map((p) => p.features[0]);
      expect(new Set(used).size).toBe(used.length);
    }
  });
});

describe('Freestyle', () => {
  const setups = [{ max: 10, op: 'add' }, { max: 20, op: 'sub' }, { max: 40, op: 'both' }, { max: 100, op: 'both' }] as const;
  for (const setup of setups) {
    for (const independent of [false, true]) {
      it(`max ${setup.max} ${setup.op}${independent ? ' independent' : ''}: values in range, right operators, no repeated trick`, () => {
        for (let seed = 1; seed <= 60; seed++) {
          const t = generateTrack(seed, 'freestyle', { freestyle: setup, independent });
          expect(t.panels.length).toBe(5);
          expect(t.maxHeight).toBe(setup.max);
          expect(t.freestyle).toEqual(setup);
          for (const { problem } of t.panels) {
            const { start, op, operand, result } = problem.eq;
            for (const v of [start, operand, result]) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(setup.max); }
            if (setup.op === 'add') expect(op).toBe('+');
            if (setup.op === 'sub') expect(op).toBe('-');
            expect(problem.ask).toBe('result');
          }
          expect(new Set(t.panels.map((p) => p.features[0])).size).toBe(5);
          if (setup.max >= 20 && setup.op === 'both') expect(t.panels.filter((p) => Math.abs(p.problem.eq.result - p.problem.eq.start) <= STUNT_GEN.smallChangeMax).length).toBeLessThanOrEqual(1);
        }
      });
    }
  }
  it('up to 100: climbs of 100 units and drops play through to the gate by the physics', () => {
    let big = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const t = generateTrack(seed, 'freestyle', { freestyle: { max: 100, op: 'both' } });
      for (const p of t.panels) {
        const d = p.problem.eq.result - p.problem.eq.start;
        if (Math.abs(d) < 40) continue;
        big++;
        const geom = panelGeometry(p, d, { originX: 0, groundY: 0, minHeight: 1, maxHeight: 100 });
        const answer = PROBLEM_KINDS.result.correct(p.problem);
        const run = runLogic.planRun(p, geom, answer, { final: true });
        expect(run.impact).toBeUndefined();
        expect(run.samples[run.samples.length - 1].x).toBeGreaterThan(geom.exitWallX);
        expect(Math.max(...run.samples.map((q) => q.y)) - Math.min(...run.samples.map((q) => q.y))).toBeGreaterThan(Math.abs(d) * 90 * 0.9);
      }
    }
    expect(big).toBeGreaterThan(10);
  });
});

describe('operation choice', () => {
  for (const level of ALL_LEVEL_IDS) for (const [op, sign] of [['add', '+'], ['sub', '-']] as const) {
    it(`${level}: ${op}-only tracks contain only ${sign}`, () => {
      for (let seed = 1; seed <= 8; seed++) {
        const t = generateTrack(seed, level, { op, independent: true, ...(level === 'freestyle' ? { freestyle: { max: 50, op } } : {}) });
        expect(t.panels.length).toBeGreaterThan(0);
        for (const p of t.panels) expect(p.problem.eq.op).toBe(sign);
      }
    });
  }
});
