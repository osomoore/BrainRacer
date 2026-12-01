import { describe, expect, it } from 'vitest';
import { KB_LAYOUT_KEYS } from '../../../shared/input/deviceInput';
import { actionBadge } from './badges';

describe('actionBadge', () => {
  it('has no badge on touch', () => { expect(actionBadge({ kind: 'touch' }, 'confirm')).toBeNull(); });
  it('pad uses face-button names', () => {
    expect(actionBadge({ kind: 'pad', index: 0 }, 'confirm')).toBe('A');
    expect(actionBadge({ kind: 'pad', index: 0 }, 'back')).toBe('B');
    expect(actionBadge({ kind: 'pad', index: 0 }, 'topFace')).toBe('Y');
  });
  it('keyboard digit badges match the real topFace key', () => {
    for (const l of [1, 2] as const) {
      const code = Object.entries(KB_LAYOUT_KEYS[l]).find(([, a]) => a === 'topFace')![0];
      expect(code).toBe(`Digit${actionBadge({ kind: 'kb', layout: l }, 'topFace')}`);
    }
  });
});
