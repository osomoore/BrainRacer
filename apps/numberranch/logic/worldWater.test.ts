import { describe, expect, it } from 'vitest';
import { WORLD_STREAM } from '../config';
import { createWorldWater } from './worldWater';

describe('world hydrology', () => {
  it('is reproducible for a seed and changes when the seed changes', () => {
    const a = createWorldWater(1234), b = createWorldWater(1234), c = createWorldWater(4321);
    const points = Array.from({ length: 160 }, (_, i) => [i * 1733 - 80_000, i * 2917 - 90_000] as const);
    expect(points.map(([x, y]) => a.sample(x, y))).toEqual(points.map(([x, y]) => b.sample(x, y)));
    expect(points.map(([x, y]) => a.sample(x, y))).not.toEqual(points.map(([x, y]) => c.sample(x, y)));
  });

  it('leaves town pads clear and marks road-water intersections as bridges', () => {
    const water = createWorldWater(771);
    expect(water.sample(2500, 4000)).toBe('dry');
    expect(water.sample(52_500, 4000)).toBe('dry');
    let bridgeFound = false;
    for (let x = -250_000; x < 250_000 && !bridgeFound; x += 42) {
      for (const y of [4000, 54_000, -46_000]) if (water.sample(x, y) === 'bridge') { bridgeFound = true; break; }
    }
    expect(bridgeFound).toBe(true);
  });

  it.each([0, 7, 2468, 4294967295])('puts a river crossing within an early ride of the ranch (%i)', seed => {
    const water = createWorldWater(seed);
    expect(water.sample(9700, 4000)).toBe('bridge');
    expect(water.sample(9730, 4250)).not.toBe('dry');
    expect(water.sample(9730, 3750)).not.toBe('dry');
  });

  it('keeps a connected edge port wet on both sides of a region seam', () => {
    let found = false;
    for (let seed = 1; seed <= 12 && !found; seed++) {
      const water = createWorldWater(seed);
      for (let cell = -3; cell <= 3 && !found; cell++) {
        const seamX = 2500 + cell * WORLD_STREAM.regionSize;
        for (let y = 29_000; y < 79_000; y += 78) {
          const left = water.sample(seamX - 42, y), right = water.sample(seamX + 42, y);
          if (left !== 'dry' && right !== 'dry') { found = true; break; }
        }
      }
    }
    expect(found).toBe(true);
  });

  it('generates connected wet corridors and broad lake water', () => {
    let stream = false, swim = false, deep = false;
    for (let seed = 2026; seed < 2032 && !(stream && swim && deep); seed++) {
      const seeded = createWorldWater(seed);
      for (let y = -150_000; y <= 150_000; y += 520) {
        for (let x = -150_000; x <= 150_000; x += 520) {
          const kind = seeded.sample(x + 79, y + 131);
          stream ||= kind === 'stream'; swim ||= kind === 'swim'; deep ||= kind === 'deep';
        }
      }
    }
    expect(stream).toBe(true);
    expect(swim).toBe(true);
    expect(deep).toBe(true);
  });
});
