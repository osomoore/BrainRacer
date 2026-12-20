import { describe, expect, it } from 'vitest';
import { COIN_ICON, TOWN_ICON, formatBottomLine } from './hudText';

describe('formatBottomLine', () => {
  it('formats a fully filled addition equation', () => {
    expect(formatBottomLine('add', 3, 4, 7, 2, 5, 12))
      .toBe(`3+4=7 ${TOWN_ICON} 2/5 ${COIN_ICON} 12`);
  });

  it('uses the subtraction and multiplication symbols', () => {
    expect(formatBottomLine('subtract', 8, 3, 5, 0, 5, 0)).toContain('8−3=5');
    expect(formatBottomLine('multiply', 6, 7, 42, 0, 5, 0)).toContain('6×7=42');
  });

  it('shows ? for an empty equation', () => {
    expect(formatBottomLine('add', null, null, null, 0, 5, 0))
      .toBe(`?+?=? ${TOWN_ICON} 0/5 ${COIN_ICON} 0`);
  });

  it('shows ? for the answer while the operands are locked and hunting', () => {
    expect(formatBottomLine('add', 3, 4, null, 0, 5, 0)).toContain('3+4=?');
  });

  it('shows ? for just the second operand', () => {
    expect(formatBottomLine('multiply', 6, null, null, 0, 5, 0)).toContain('6×?=?');
  });
});
