import { describe, expect, it } from 'vitest';
import { CHIP_KEYS, moveChip, toggleChip } from './questionPick';

describe('question chips', () => {
  it('wraps between Math and Reading', () => {
    expect(CHIP_KEYS).toEqual(['math', 'reading']);
    expect(moveChip(0, -1)).toBe(1);
    expect(moveChip(1, 1)).toBe(0);
  });

  it('toggles the focused chip and keeps at least one on', () => {
    const mathOnly = { math: true, reading: false, jbq: false };
    expect(toggleChip(mathOnly, 0)).toBe(mathOnly);
    expect(toggleChip(mathOnly, 1)).toEqual({ ...mathOnly, reading: true });
  });
});
