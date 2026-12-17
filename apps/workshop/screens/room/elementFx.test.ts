import { afterEach, describe, expect, it } from 'vitest';
import { WS_ELEMENT_FX, WS_PARTICLE_QUALITY, WS_ROOM_FX } from '../../config';
import { OFFHAND, PROFILE_WAND_GRIP, WAND_TIP } from '../../art/faery/fit';
import { setParticleQuality } from '../../shell/particleQuality';
import {
  ELEMENT_FX_DEFAULTS, clampElementFxCount, clampElementFxSize, elementFxFrequency, lanternGlowTint,
  pixieDustLocal, qualityScaledCount, splitAmbientCount, wandSparkleCount, wandTipLocal, wingArcFrequency,
} from './elementFx';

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

describe('ambient element fx (stations/board)', () => {
  it('splits the ambient count across the two wing emitters so they add back up to it', () => {
    expect(splitAmbientCount(16)).toEqual([8, 8]);
    expect(splitAmbientCount(11)).toEqual([5, 6]);
    expect(splitAmbientCount(0)).toEqual([0, 0]);
    expect(splitAmbientCount(-4)).toEqual([0, 0]);
  });

  it('keeps the wand sparkle to roughly a third of the ambient count, never zero', () => {
    expect(wandSparkleCount(WS_ELEMENT_FX.stationCount)).toBe(Math.round(WS_ELEMENT_FX.stationCount / 3));
    expect(wandSparkleCount(WS_ELEMENT_FX.boardCount)).toBe(Math.round(WS_ELEMENT_FX.boardCount / 3));
    expect(wandSparkleCount(1)).toBe(1);
    expect(wandSparkleCount(0)).toBe(1);
  });

  it('uses the longer trail lifespan for the wing arcs, emitting more often for a higher count', () => {
    expect(wingArcFrequency(8)).toBeCloseTo(WS_ELEMENT_FX.trailLifespanMs / 8, 6);
    expect(wingArcFrequency(16)).toBeLessThan(wingArcFrequency(8));
  });

  it('never emits the wing arcs faster than the shared floor, however large the count', () => {
    expect(wingArcFrequency(WS_ROOM_FX.countMax * 1000)).toBe(WS_ROOM_FX.minFrequencyMs);
  });

  it('places the wand tip straight on the root in front view, matching composite.ts', () => {
    expect(wandTipLocal('front')).toEqual(WAND_TIP.front);
  });

  it('places the wand tip inside the hand grip in side view, matching composite.ts', () => {
    const { drawn, leftHand } = PROFILE_WAND_GRIP;
    expect(wandTipLocal('side')).toEqual({
      x: leftHand.x - drawn.x + WAND_TIP.side.x,
      y: leftHand.y - drawn.y + WAND_TIP.side.y,
    });
  });
});

describe('particle quality scaling', () => {
  afterEach(() => setParticleQuality('normal'));

  it('leaves the count unchanged for normal', () => {
    setParticleQuality('normal');
    expect(qualityScaledCount(50)).toBe(50);
  });

  it('thins the count for light, by WS_PARTICLE_QUALITY.lightScale, never below 1', () => {
    setParticleQuality('light');
    expect(qualityScaledCount(30)).toBe(Math.round(30 * WS_PARTICLE_QUALITY.lightScale));
    expect(qualityScaledCount(1)).toBeGreaterThanOrEqual(1);
  });

  it('drops the count to 0 for off', () => {
    setParticleQuality('off');
    expect(qualityScaledCount(50)).toBe(0);
  });
});

describe('pixie dust anchor', () => {
  it('resolves to the same point the equipped Extra is actually drawn at (OFFHAND, fit.ts)', () => {
    expect(pixieDustLocal('front')).toEqual(OFFHAND.front);
    expect(pixieDustLocal('side')).toEqual(OFFHAND.side);
  });
});

describe('lantern glow tint', () => {
  it('has a tint for every lantern variant that is not "none"', () => {
    for (const id of ['lantern.glowMoss', 'lantern.moonBeam', 'lantern.starlight', 'lantern.sunrise']) {
      expect(lanternGlowTint(id)).toBe(WS_ELEMENT_FX.lanternGlowTint[id]);
    }
  });

  it('is undefined for "none", unknown ids, and undefined', () => {
    expect(lanternGlowTint('lantern.none')).toBeUndefined();
    expect(lanternGlowTint('not-a-lantern')).toBeUndefined();
    expect(lanternGlowTint(undefined)).toBeUndefined();
  });
});
