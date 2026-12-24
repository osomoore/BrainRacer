import { afterEach, describe, expect, it, vi } from 'vitest';
import { KB_LAYOUT_KEYS, type DeviceAction, type DeviceId } from '../../../shared/input/deviceInput';
import { actionBadge, actionLabel } from './badges';

const PAD: DeviceId = { kind: 'pad', index: 0 };
const FACE: DeviceAction[] = ['confirm', 'back', 'topFace', 'leftFace', 'menu'];

describe('action prompts', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has no badge on touch', () => { expect(actionBadge({ kind: 'touch' }, 'confirm')).toBeNull(); });
  it('prints the letters of the controller family', () => {
    for (const family of ['xbox', 'other'] as const) {
      expect(FACE.map((a) => actionLabel(PAD, a, family))).toEqual(['A', 'B', 'Y', 'X', 'Start']);
    }
    expect(FACE.map((a) => actionLabel(PAD, a, 'nintendo'))).toEqual(['B', 'A', 'X', 'Y', '+']);
    expect(actionLabel(PAD, 'up', 'nintendo')).toBe('↑');
  });
  it('keeps the badge colour on the action, not the letter', () => {
    expect(actionBadge(PAD, 'confirm', 'nintendo')).toEqual({ label: 'B', tone: 'go' });
    expect(actionBadge(PAD, 'back', 'nintendo')).toEqual({ label: 'A', tone: 'stop' });
  });
  it('detects each connected pad separately', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [
      { id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)' }, { id: 'Xbox Wireless Controller' }, null,
    ] });
    expect([0, 1, 2].map((index) => actionLabel({ kind: 'pad', index }, 'confirm'))).toEqual(['B', 'A', 'A']);
  });
  it('keyboard digit badges match the real topFace key', () => {
    for (const l of [1, 2] as const) {
      const code = Object.entries(KB_LAYOUT_KEYS[l]).find(([, a]) => a === 'topFace')![0];
      expect(code).toBe(`Digit${actionLabel({ kind: 'kb', layout: l }, 'topFace')}`);
    }
  });
});
