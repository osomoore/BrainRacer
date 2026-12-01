import { describe, expect, it } from 'vitest';
import { columnPlan, revealBeats } from './columns';

const answer = (p: NonNullable<ReturnType<typeof columnPlan>>): number => p.steps.reduce((s, st) => s + (st.digit ?? 0) * 10 ** st.place, 0);

describe('columnPlan', () => {
  it('adds with a carry', () => {
    const p = columnPlan(27, '+', 15)!;
    expect(p.places).toBe(2);
    expect(p.steps[0]).toMatchObject({ aDigit: 7, bDigit: 5, carryOut: true, digit: 2 });
    expect(p.steps[1]).toMatchObject({ carryIn: true, carryOut: false, digit: 4 });
  });
  it('adds without a carry, single digit bottom', () => {
    const p = columnPlan(23, '+', 4)!;
    expect(p.steps[0].carryOut).toBe(false);
    expect(p.steps[1]).toMatchObject({ bDigit: null, digit: 2 });
  });
  it('subtracts with a borrow', () => {
    const p = columnPlan(52, '-', 17)!;
    expect(p.steps[0]).toMatchObject({ borrowOut: true, aEffective: 12, digit: 5 });
    expect(p.steps[1]).toMatchObject({ borrowIn: true, aReduced: 4, digit: 3 });
  });
  it('borrows across a zero to 100', () => {
    const p = columnPlan(100, '-', 1)!;
    expect(p.places).toBe(3);
    expect(answer(p)).toBe(99);
    expect(p.steps[2].digit).toBeNull();
  });
  it('carries into a third digit', () => {
    const p = columnPlan(60, '+', 40)!;
    expect(p.places).toBe(3);
    expect(p.steps.map((s) => s.digit)).toEqual([0, 0, 1]);
  });
  it('answers match for many pairs', () => {
    for (let a = 0; a <= 100; a += 3) for (let b = 0; b <= 100; b += 7) {
      expect(answer(columnPlan(a, '+', b)!)).toBe(a + b);
      if (a >= b) expect(answer(columnPlan(a, '-', b)!)).toBe(a - b);
    }
  });
  it('rejects negatives and bad input', () => {
    expect(columnPlan(3, '-', 5)).toBeNull();
    expect(columnPlan(1.5, '+', 2)).toBeNull();
  });
});

describe('revealBeats', () => {
  const kinds = (a: number, op: '+' | '-', b: number): string[] => revealBeats(columnPlan(a, op, b)!).map((x) => `${x.kind}${x.place}`);
  it('add with a carry', () => expect(kinds(27, '+', 15)).toEqual(['place0', 'carry0', 'place1']));
  it('add without a carry', () => expect(kinds(23, '+', 4)).toEqual(['place0', 'place1']));
  it('subtract with a borrow', () => expect(kinds(52, '-', 17)).toEqual(['borrow0', 'place0', 'place1']));
  it('subtract without a borrow', () => expect(kinds(58, '-', 17)).toEqual(['place0', 'place1']));
  it('final carry into the hundreds', () => expect(kinds(60, '+', 40)).toEqual(['place0', 'place1', 'carry1']));
  it('borrow chain 100 - 1', () => expect(kinds(100, '-', 1)).toEqual(['borrow0', 'place0', 'borrow1', 'place1']));
});
