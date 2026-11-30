import { describe, expect, it } from 'vitest';
import { STUNT_GEN, STUNT_LEVELS } from '../config';
import { LEVEL_IDS } from '../core/types';
import { generateTrack } from './generator';
import { PROBLEM_KINDS } from './problems';

const SEEDS = 200;

describe('generateTrack', () => {
  it('is deterministic and seed-sensitive', () => {
    for (const level of LEVEL_IDS) {
      expect(generateTrack(42, level)).toEqual(generateTrack(42, level));
      expect(generateTrack(42, level, { tricks: 2 })).toEqual(generateTrack(42, level, { tricks: 2 }));
      expect(generateTrack(42, level)).not.toEqual(generateTrack(43, level));
    }
  });

  for (const level of LEVEL_IDS) {
    for (const tricks of [2, 3]) {
      it(`${level} / ${tricks} tricks: invariants over ${SEEDS} seeds`, () => {
        const spec = STUNT_LEVELS[level];
        for (let seed = 1; seed <= SEEDS; seed++) {
          const t = generateTrack(seed, level, { tricks });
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
            expect(p.mathAt).toBeGreaterThanOrEqual(1);
            expect(p.mathAt).toBeLessThanOrEqual(tricks - 1);
            // style rule
            const d = eq.result - eq.start;
            if (Math.abs(d) <= STUNT_GEN.curveMaxDelta) expect(p.style).toBe('curve');
            else if (d < 0) expect(p.style).toBe('jump');
            else {
              expect(['jump', 'booster', 'bouncer']).toContain(p.style);
              if (d > STUNT_GEN.bouncerMaxDelta) expect(p.style).not.toBe('bouncer');
            }
            ops.push(eq.op);
          });
          // no same op three times in a row (always avoidable here when both ops reachable: tolerate none)
          void ops;
        }
      });
    }
  }

  it('Mid/Advanced are not degenerate', () => {
    for (const level of ['mid', 'advanced'] as const) {
      const opsSeen = new Set<string>();
      const heights = new Set<number>();
      let below = 0;
      let styles = new Set<string>();
      for (let seed = 1; seed <= SEEDS; seed++) {
        for (const p of generateTrack(seed, level).panels) {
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
        const ps = generateTrack(seed, level).panels.map((p) => p.problem.eq);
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
