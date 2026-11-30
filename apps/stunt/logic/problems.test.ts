import { describe, expect, it } from 'vitest';
import { Rng } from '../../workshop/core/rng';
import { STUNT_LEVELS } from '../config';
import type { AskKind, Equation } from '../core/types';
import { answerFromEntry, MINUS, PROBLEM_KINDS } from './problems';
import { applyEntry } from './numberEntry';

const spec = STUNT_LEVELS.mid;
const eqs: Equation[] = [
  { start: 3, op: '+', operand: 4, result: 7 },
  { start: 12, op: '-', operand: 5, result: 7 },
];

describe('problem kinds', () => {
  for (const ask of ['result', 'operator', 'operand'] as AskKind[]) {
    for (const eq of eqs) {
      it(`${ask} ${eq.start}${eq.op}${eq.operand}: initial is wrong, correct passes`, () => {
        const k = PROBLEM_KINDS[ask];
        const p = k.make(eq, spec, new Rng(5));
        expect(k.evaluate(p, p.initial).pass).toBe(false);
        const o = k.evaluate(p, k.correct(p));
        expect(o.pass).toBe(true);
        expect(o.arrival).toBe(eq.result);
        expect(o.opening).toBe(eq.result);
        expect(o.rampDelta).toBe(eq.result - eq.start);
      });
    }
  }
  it('result: car always goes to the true result', () => {
    const p = PROBLEM_KINDS.result.make(eqs[0], spec, new Rng(1));
    const o = PROBLEM_KINDS.result.evaluate(p, { kind: 'number', value: 12 });
    expect(o).toEqual({ pass: false, arrival: 7, opening: 12, rampDelta: 4 });
  });
  it('operator: wrong op follows the player ramp', () => {
    const p = PROBLEM_KINDS.operator.make(eqs[0], spec, new Rng(1));
    const o = PROBLEM_KINDS.operator.evaluate(p, { kind: 'operator', op: '-' });
    expect(o).toEqual({ pass: false, arrival: -1, opening: 7, rampDelta: -4 });
  });
  it('operand: ramp follows the player number with the true op', () => {
    const p = PROBLEM_KINDS.operand.make(eqs[1], spec, new Rng(1));
    const o = PROBLEM_KINDS.operand.evaluate(p, { kind: 'number', value: 2 });
    expect(o).toEqual({ pass: false, arrival: 10, opening: 7, rampDelta: -2 });
  });
  it('operand: range keeps start +/- n on the track; initial is not the answer', () => {
    for (const eq of eqs) {
      const p = PROBLEM_KINDS.operand.make(eq, spec, new Rng(9));
      expect(p.min).toBe(1);
      expect(p.max).toBe(eq.op === '+' ? spec.maxHeight - eq.start : eq.start - spec.minHeight);
      const v = (p.initial as { value: number }).value;
      expect(v).toBeGreaterThanOrEqual(p.min);
      expect(v).toBeLessThanOrEqual(p.max);
      expect(v).not.toBe(eq.operand);
    }
  });
  it('ramp labels', () => {
    const r = PROBLEM_KINDS.result.make(eqs[1], spec, new Rng(1));
    expect(PROBLEM_KINDS.result.rampLabel(r, r.initial)).toBe(`${MINUS}5`);
    const r0 = PROBLEM_KINDS.result.make(eqs[0], spec, new Rng(1));
    expect(PROBLEM_KINDS.result.rampLabel(r0, r0.initial)).toBe('+4');
    const o = PROBLEM_KINDS.operator.make(eqs[0], spec, new Rng(1));
    expect(PROBLEM_KINDS.operator.rampLabel(o, { kind: 'operator', op: '-' })).toBe(`${MINUS} 4`);
    const n = PROBLEM_KINDS.operand.make(eqs[0], spec, new Rng(1));
    expect(PROBLEM_KINDS.operand.rampLabel(n, { kind: 'number', value: 3 })).toBe('+ 3');
  });
  it('entry: numbers only, bounds', () => {
    const r = PROBLEM_KINDS.result.make(eqs[0], spec, new Rng(1));
    const e = PROBLEM_KINDS.result.entry(r, r.initial)!;
    expect(e.min).toBe(1);
    expect(e.max).toBe(20);
    expect(answerFromEntry(applyEntry(e, 'up'))).toEqual({ kind: 'number', value: 4 });
    const o = PROBLEM_KINDS.operator.make(eqs[0], spec, new Rng(1));
    expect(PROBLEM_KINDS.operator.entry(o, o.initial)).toBeNull();
    const n = PROBLEM_KINDS.operand.make(eqs[0], spec, new Rng(1));
    expect(PROBLEM_KINDS.operand.entry(n, n.initial)!.max).toBe(17);
  });
});
