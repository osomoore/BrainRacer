import { describe, expect, it } from 'vitest';
import { cycleDifficulty, cycleOp, cycleRiderIndex, moveOptionsRow } from './optionsLogic';

describe('moveOptionsRow', () => {
  it('wraps forward and backward over 4 rows', () => {
    expect(moveOptionsRow(0, 1)).toBe(1);
    expect(moveOptionsRow(3, 1)).toBe(0);
    expect(moveOptionsRow(0, -1)).toBe(3);
  });
});

describe('cycleOp', () => {
  it('wraps through add/subtract/multiply', () => {
    expect(cycleOp('add', 1)).toBe('subtract');
    expect(cycleOp('multiply', 1)).toBe('add');
    expect(cycleOp('add', -1)).toBe('multiply');
  });
});

describe('cycleDifficulty', () => {
  it('wraps through easy/medium/hard', () => {
    expect(cycleDifficulty('easy', 1)).toBe('medium');
    expect(cycleDifficulty('hard', 1)).toBe('easy');
    expect(cycleDifficulty('easy', -1)).toBe('hard');
  });
});

describe('cycleRiderIndex', () => {
  it('wraps within the profile count', () => {
    expect(cycleRiderIndex(0, 1, 3)).toBe(1);
    expect(cycleRiderIndex(2, 1, 3)).toBe(0);
    expect(cycleRiderIndex(0, -1, 3)).toBe(2);
  });
  it('stays at 0 when there are no profiles', () => {
    expect(cycleRiderIndex(0, 1, 0)).toBe(0);
  });
});
