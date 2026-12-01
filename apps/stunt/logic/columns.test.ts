import { describe, expect, it } from 'vitest';
import { columnPlan, revealBeats, type SubProblem } from './columns';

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
  it('borrow chain 100 - 1', () => expect(kinds(100, '-', 1)).toEqual(['borrow0', 'place0', 'borrow1', 'place1', 'place2']));
  const subs = (a: number, op: '+' | '-', b: number): string[] => revealBeats(columnPlan(a, op, b)!).filter((x) => x.sub).map((x) => {
    const u = x.sub as SubProblem;
    return `${u.terms.join(op)}=${u.result}${u.fade ? 'f' : ''}`;
  });
  it('sub-problems 85 - 13', () => expect(subs(85, '-', 13)).toEqual(['5-3=2', '8-1=7']));
  it('sub-problems 52 - 17 (borrow worked in)', () => expect(subs(52, '-', 17)).toEqual(['12-7=5', '4-1=3']));
  it('sub-problems 27 + 15 (carry is a term)', () => {
    expect(subs(27, '+', 15)).toEqual(['7+5=12', '2+1+1=4']);
    expect(revealBeats(columnPlan(27, '+', 15)!)[2].sub?.carryTerm).toBe(true);
  });
  it('44 - 41: the tens zero is shown, then fades', () => {
    expect(subs(44, '-', 41)).toEqual(['4-1=3', '4-4=0f']);
  });
  it('60 + 40: the hundreds digit comes from the carry', () => expect(subs(60, '+', 40)).toEqual(['0+0=0', '6+4=10']));
  it('100 - 1', () => expect(subs(100, '-', 1)).toEqual(['10-1=9', '9-0=9', '0-0=0f']));
});
