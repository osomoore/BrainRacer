import { describe, expect, it } from 'vitest';
import { HUD_SCALE_FLOOR, computeHudScale } from './hudScale';

describe('computeHudScale', () => {
  it('is 1 at the 1080p reference height', () => {
    expect(computeHudScale(1080)).toBe(1);
  });

  it('scales down proportionally for a 720p projector', () => {
    expect(computeHudScale(720)).toBeCloseTo(720 / 1080, 5);
  });

  it('scales up for a taller-than-reference screen', () => {
    expect(computeHudScale(2160)).toBe(2);
  });

  it('floors so a small desktop window stays readable', () => {
    expect(computeHudScale(200)).toBe(HUD_SCALE_FLOOR);
    expect(computeHudScale(0)).toBe(HUD_SCALE_FLOOR);
  });

  it('floors on invalid input rather than producing NaN or Infinity', () => {
    expect(computeHudScale(Number.NaN)).toBe(HUD_SCALE_FLOOR);
    expect(computeHudScale(-5)).toBe(HUD_SCALE_FLOOR);
  });
});
