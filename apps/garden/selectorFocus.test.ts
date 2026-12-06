import { describe, expect, it } from 'vitest';
import { GARDEN_EDITIONS } from './editions';
import { selectorLevelSlots, selectorMoveVertical } from './selectorFocus';

describe('selector focus', () => {
  it('uses only cancel before the grid for Basics', () => {
    const left = selectorLevelSlots(GARDEN_EDITIONS['basics-2027']).length + 1;
    expect(left).toBe(1);
    expect(selectorMoveVertical(0, 1, left, 12, 4)).toBe(0);
    expect(selectorMoveVertical(1, 1, left, 12, 4)).toBe(5);
    expect(selectorMoveVertical(5, -1, left, 12, 4)).toBe(1);
    expect(selectorMoveVertical(9, 1, left, 12, 4)).toBe(9);
  });
  it('keeps three levels and cancel for regular JBQ', () => {
    expect(selectorLevelSlots(GARDEN_EDITIONS.jbq)).toEqual([10, 20, 30]);
    expect(selectorMoveVertical(4, 1, 4, 10, 3)).toBe(7);
  });
});
