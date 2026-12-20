import { describe, expect, it } from 'vitest';
import { answerFor, decoysFor, operandPool, orderOperands, pointsFor, unionPools } from './arithmetic';
import { MATH } from '../config';

describe('orderOperands', () => {
  it('swaps subtraction operands so the answer is never negative', () => {
    expect(orderOperands('subtract', 3, 8)).toEqual([8, 3]);
    expect(orderOperands('subtract', 8, 3)).toEqual([8, 3]);
  });

  it('leaves equal subtraction operands alone (answer zero is fine)', () => {
    expect(orderOperands('subtract', 5, 5)).toEqual([5, 5]);
  });

  it('preserves the caught order for operations that commute', () => {
    expect(orderOperands('add', 3, 8)).toEqual([3, 8]);
    expect(orderOperands('multiply', 3, 8)).toEqual([3, 8]);
  });
});

describe('answerFor', () => {
  it('computes each operation', () => {
    expect(answerFor('add', 7, 8)).toBe(15);
    expect(answerFor('subtract', 8, 3)).toBe(5);
    expect(answerFor('multiply', 7, 8)).toBe(56);
  });

  it('never returns a negative once operands are ordered', () => {
    const [a, b] = orderOperands('subtract', 2, 9);
    expect(answerFor('subtract', a, b)).toBe(7);
  });
});

describe('pointsFor', () => {
  it('bands by the larger operand per the spec table', () => {
    expect(pointsFor(2, 3, 10)).toBe(1);   // both under 10
    expect(pointsFor(9, 9, 10)).toBe(1);
    expect(pointsFor(10, 3, 10)).toBe(2);  // under 20
    expect(pointsFor(19, 1, 10)).toBe(2);
    expect(pointsFor(20, 1, 10)).toBe(3);  // under 30
    expect(pointsFor(45, 45, 10)).toBe(5); // under 50
  });

  it('pays multiplication modestly, as specified (9x9 scores the same as 2+3)', () => {
    expect(pointsFor(9, 9, 10)).toBe(pointsFor(2, 3, 10));
  });
});

describe('operandPool', () => {
  it('is the inclusive range of catchable operands', () => {
    expect(operandPool({ min: 1, max: 5 })).toEqual([1, 2, 3, 4, 5]);
  });

  it('covers each configured difficulty without exceeding what a horse can carry', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      for (const op of ['add', 'subtract', 'multiply'] as const) {
        const pool = operandPool(MATH.range[level][op]);
        expect(pool.length).toBeGreaterThan(0);
        expect(Math.max(...pool)).toBeLessThanOrEqual(MATH.maxHorseNumber);
      }
    }
  });

  it('keeps every reachable hard-multiply answer within what a horse can carry', () => {
    const { max } = MATH.range.hard.multiply;
    expect(max * max).toBeLessThanOrEqual(MATH.maxHorseNumber);
  });
});

describe('unionPools', () => {
  it('merges two players ranges, ascending and deduplicated', () => {
    expect(unionPools([1, 2, 3], [3, 4])).toEqual([1, 2, 3, 4]);
  });

  it('handles no pools at all', () => {
    expect(unionPools()).toEqual([]);
  });
});

describe('decoysFor', () => {
  it('spawns near misses around the answer', () => {
    expect(decoysFor(20, [1, -1, 10, -10], 144)).toEqual([21, 19, 30, 10]);
  });

  it('never includes the answer itself', () => {
    expect(decoysFor(20, [0, 1], 144)).toEqual([21]);
  });

  it('clamps out numbers a horse cannot carry', () => {
    expect(decoysFor(2, [-1, -10], 144)).toEqual([1]);
    expect(decoysFor(144, [1, -1], 144)).toEqual([143]);
  });

  it('does not repeat a number when two offsets collide', () => {
    expect(decoysFor(10, [1, 1, -1], 144)).toEqual([11, 9]);
  });
});
