import { describe, expect, it } from 'vitest';
import { WS_ROOM_FX } from '../../config';
import { ELEMENT_FX_DEFAULTS, clampElementFxCount, clampElementFxSize, elementFxFrequency } from './elementFx';

describe('room element fx tunables', () => {
  it('starts at the count the playtest asked for', () => {
    expect(ELEMENT_FX_DEFAULTS.count).toBe(50);
  });

  it('clamps count and size into their slider range', () => {
    expect(clampElementFxCount(-10)).toBe(WS_ROOM_FX.countMin);
    expect(clampElementFxCount(1e6)).toBe(WS_ROOM_FX.countMax);
    expect(clampElementFxSize(-1)).toBe(WS_ROOM_FX.sizeMin);
    expect(clampElementFxSize(1e6)).toBe(WS_ROOM_FX.sizeMax);
  });

  it('emits more often for a higher count, since density is quantity x lifespan / frequency', () => {
    expect(elementFxFrequency(40)).toBeGreaterThan(elementFxFrequency(80));
    expect(elementFxFrequency(50)).toBeCloseTo(WS_ROOM_FX.lifespanMs / 50, 6);
  });

  it('never emits faster than the floor, however large the count', () => {
    expect(elementFxFrequency(WS_ROOM_FX.countMax * 100)).toBe(WS_ROOM_FX.minFrequencyMs);
  });
});
