import { describe, expect, it } from 'vitest';
import {
  bankedPoints, catchHorse, corralFull, emptyEquation, isHunting, releaseLast, unloadCorral, withOp,
  type EquationState,
} from './equation';

const BAND = 10;

/** Catch a run of horses in order, asserting nothing about the intermediate outcomes. */
function catchAll(start: EquationState, ...numbers: number[]): EquationState {
  return numbers.reduce((s, n) => catchHorse(s, n, BAND).state, start);
}

describe('catchHorse', () => {
  it('fills the first operand slot', () => {
    const out = catchHorse(emptyEquation('add'), 3, BAND);
    expect(out.kind).toBe('operand');
    expect(out.state.a).toBe(3);
    expect(isHunting(out.state)).toBe(false);
  });

  it('locks the answer once both operands are caught', () => {
    const out = catchHorse(catchAll(emptyEquation('add'), 3), 8, BAND);
    expect(out.kind).toBe('locked');
    if (out.kind !== 'locked') throw new Error('expected locked');
    expect(out.answer).toBe(11);
    expect(isHunting(out.state)).toBe(true);
  });

  it('auto-orders subtraction so the hunted answer is never negative', () => {
    const out = catchHorse(catchAll(emptyEquation('subtract'), 3), 8, BAND);
    if (out.kind !== 'locked') throw new Error('expected locked');
    expect(out.state.a).toBe(8);
    expect(out.state.b).toBe(3);
    expect(out.answer).toBe(5);
  });

  it('banks a completed equation with points from the operands', () => {
    const hunting = catchAll(emptyEquation('add'), 3, 8);
    const out = catchHorse(hunting, 11, BAND);
    expect(out.kind).toBe('completed');
    if (out.kind !== 'completed') throw new Error('expected completed');
    expect(out.banked).toEqual({ a: 3, b: 8, answer: 11, points: 1 });
    // Slots clear for the next equation; the bank keeps the result.
    expect(out.state.a).toBeNull();
    expect(out.state.answer).toBeNull();
    expect(out.state.banked).toHaveLength(1);
  });

  it('bounces a wrong answer without changing anything', () => {
    const hunting = catchAll(emptyEquation('add'), 3, 8);
    const out = catchHorse(hunting, 12, BAND);
    expect(out.kind).toBe('bounced');
    expect(out.state).toBe(hunting);
    expect(out.state.banked).toHaveLength(0);
  });

  it('scores a big multiplication by its operands, not its answer', () => {
    const out = catchHorse(catchAll(emptyEquation('multiply'), 9, 9), 81, BAND);
    if (out.kind !== 'completed') throw new Error('expected completed');
    expect(out.banked.points).toBe(1);
  });

  it('does not mutate the state handed to it', () => {
    const before = emptyEquation('add');
    catchHorse(before, 5, BAND);
    expect(before.a).toBeNull();
  });
});

describe('releaseLast', () => {
  it('pops the second operand and unlocks the hunt', () => {
    const hunting = catchAll(emptyEquation('add'), 3, 8);
    const out = releaseLast(hunting);
    expect(out.a).toBe(3);
    expect(out.b).toBeNull();
    expect(out.answer).toBeNull();
    expect(isHunting(out)).toBe(false);
  });

  it('pops the first operand when that is all there is', () => {
    expect(releaseLast(catchAll(emptyEquation('add'), 3)).a).toBeNull();
  });

  it('is a no-op on an empty equation', () => {
    const empty = emptyEquation('add');
    expect(releaseLast(empty)).toBe(empty);
  });

  it('never touches banked equations', () => {
    const banked = catchAll(emptyEquation('add'), 3, 8, 11, 4);
    expect(releaseLast(banked).banked).toHaveLength(1);
  });

  it('lets a stuck player re-pick a reachable answer', () => {
    // Locked onto 9 x 9 = 81, cannot find an 81, so drop back and take 9 x 2 instead.
    const stuck = catchAll(emptyEquation('multiply'), 9, 9);
    const out = catchHorse(releaseLast(stuck), 2, BAND);
    if (out.kind !== 'locked') throw new Error('expected locked');
    expect(out.answer).toBe(18);
  });
});

describe('corral', () => {
  it('fills at the configured number of completed equations', () => {
    let s = emptyEquation('add');
    for (let i = 0; i < 5; i++) s = catchAll(s, 1, 1, 2);
    expect(s.banked).toHaveLength(5);
    expect(corralFull(s, 5)).toBe(true);
    expect(corralFull(s, 10)).toBe(false);
  });

  it('sums banked points', () => {
    const s = catchAll(emptyEquation('add'), 3, 8, 11, 20, 5, 25);
    expect(bankedPoints(s)).toBe(1 + 3); // larger operands 8 and 20
  });

  it('unloading in town clears the bank but keeps the equation in progress', () => {
    const s = catchAll(emptyEquation('add'), 3, 8, 11, 4);
    const out = unloadCorral(s);
    expect(out.banked).toHaveLength(0);
    expect(out.a).toBe(4);
    expect(bankedPoints(out)).toBe(0);
  });
});

describe('withOp', () => {
  it('resets the in-progress equation but keeps the bank', () => {
    const s = catchAll(emptyEquation('add'), 3, 8, 11, 4);
    const out = withOp(s, 'multiply');
    expect(out.op).toBe('multiply');
    expect(out.a).toBeNull();
    expect(out.answer).toBeNull();
    expect(out.banked).toHaveLength(1);
  });
});
