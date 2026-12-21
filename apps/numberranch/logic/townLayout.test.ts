import { describe, expect, it } from 'vitest';
import { townPlaceAt } from './townLayout';

describe('town interaction layout', () => {
  const center = { x: 2400, y: 1800 };
  it('recognizes the fenced Corral and saloon street zone relative to depot center', () => {
    expect(townPlaceAt(center, { x: 2050, y: 1420 })).toBe('corral');
    expect(townPlaceAt(center, { x: 1900, y: 2190 })).toBe('outfitter');
  });
  it('keeps the depot and the open street outside place zones', () => {
    expect(townPlaceAt(center, center)).toBeNull();
    expect(townPlaceAt(center, { x: center.x, y: center.y + 70 })).toBeNull();
  });
});
