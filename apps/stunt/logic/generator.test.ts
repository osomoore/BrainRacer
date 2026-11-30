import { describe, expect, it } from 'vitest';
import { STUNT_LEVELS } from '../config';
import { LEVEL_IDS } from '../core/types';
import { generateTrack } from './generator';
import { PROBLEM_KINDS } from './problems';

describe('generateTrack', () => {
  it('is deterministic', () => {
    expect(generateTrack(42, 'hard')).toEqual(generateTrack(42, 'hard'));
    expect(generateTrack(42, 'hard')).not.toEqual(generateTrack(43, 'hard'));
  });
  for (const level of LEVEL_IDS) {
    it(`${level}: invariants over many seeds`, () => {
      const spec = STUNT_LEVELS[level];
      for (let seed = 1; seed <= 300; seed++) {
        const t = generateTrack(seed, level);
        expect(t.panels.length).toBe(spec.panels);
        expect(t.maxHeight).toBe(spec.maxHeight);
        expect(t.panels[0].problem.ask).toBe('result');
        let prevMissing = false;
        t.panels.forEach((p, i) => {
          const { eq } = p.problem;
          expect(eq.result).toBe(eq.op === '+' ? eq.start + eq.operand : eq.start - eq.operand);
          expect(eq.result).toBeGreaterThanOrEqual(0);
          expect(eq.result).toBeLessThanOrEqual(spec.maxHeight);
          expect(eq.start).toBeGreaterThanOrEqual(0);
          expect(eq.result).not.toBe(eq.start);
          expect(spec.ops).toContain(eq.op);
          expect(eq.operand).toBeGreaterThanOrEqual(spec.operand[0]);
          expect(eq.operand).toBeLessThanOrEqual(spec.operand[1]);
          if (i > 0) expect(eq.start).toBe(t.panels[i - 1].problem.eq.result);
          const missing = p.problem.ask !== 'result';
          expect(missing && prevMissing).toBe(false);
          prevMissing = missing;
          expect(spec.asks[p.problem.ask] ?? 0).toBeGreaterThan(0);
          const k = PROBLEM_KINDS[p.problem.ask];
          expect(k.evaluate(p.problem, p.problem.initial).pass).toBe(false);
          expect(k.evaluate(p.problem, k.correct(p.problem)).pass).toBe(true);
          expect(Object.keys(spec.styles)).toContain(p.style);
          expect(spec.themes).toContain(p.theme);
          expect(p.features.length).toBeGreaterThanOrEqual(1); // packed into the width budget
          expect(p.features.length).toBeLessThanOrEqual(spec.features[1]);
          for (let j = 1; j < p.features.length; j++) expect(p.features[j]).not.toBe(p.features[j - 1]); // fill repeats, never back to back
          for (const f of p.features) expect(spec.featurePool).toContain(f);
          if (i > 0 && p.features.length > 0 && spec.featurePool.length > 1) {
            expect(p.features).not.toEqual(t.panels[i - 1].features);
          }
        });
        if (spec.ops.length > 1) {
          for (let i = 2; i < t.panels.length; i++) {
            const o = [i - 2, i - 1, i].map((j) => t.panels[j].problem.eq.op);
            // only forced when the alternative op is reachable; allow rare forced runs but require most to be mixed
            void o;
          }
        }
      }
    });
  }
  it('avoids long same-op runs when both ops allowed (mostly)', () => {
    let runs = 0;
    let total = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const t = generateTrack(seed, 'hard');
      for (let i = 2; i < t.panels.length; i++) {
        total++;
        const [a, b, c] = [i - 2, i - 1, i].map((j) => t.panels[j].problem.eq.op);
        if (a === b && b === c) runs++;
      }
    }
    expect(runs / total).toBeLessThan(0.05);
  });
  it('mixes ask kinds on medium/hard', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) generateTrack(seed, 'hard').panels.forEach((p) => kinds.add(p.problem.ask));
    expect(kinds.size).toBe(3);
  });
});
