import type Phaser from 'phaser';
import { afterEach, describe, expect, it } from 'vitest';
import { WS_ELEMENT_FX, WS_PARTICLE_QUALITY, WS_ROOM_FX } from '../../config';
import { WAND_NEUTRAL_FX } from '../../art/faery/elementArt';
import { LANTERN_FLOAT, OFFHAND, PROFILE_WAND_GRIP, WAND_TIP } from '../../art/faery/fit';
import { setParticleQuality } from '../../shell/particleQuality';
import {
  ELEMENT_FX_DEFAULTS, clampElementFxCount, clampElementFxSize, elementFxFrequency, lanternFloatLocal,
  lanternGlowTint, pixieDustLocal, qualityScaledCount, qualityScaledLifespan,
  splitAmbientCount, startElementFx, startWingArcFx, wandSparkleCount, wandTipLocal, wingArcFrequency,
  wingTipLocal,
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
    expect(elementFxFrequency(50)).toBeCloseTo(qualityScaledLifespan(WS_ROOM_FX.lifespanMs) / 50, 6);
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
    expect(wingArcFrequency(8)).toBeCloseTo(qualityScaledLifespan(WS_ELEMENT_FX.trailLifespanMs) / 8, 6);
    expect(wingArcFrequency(16)).toBeLessThan(wingArcFrequency(8));
  });

  it('never emits the wing arcs faster than the shared floor, however large the count', () => {
    expect(wingArcFrequency(WS_ROOM_FX.countMax * 1000)).toBe(WS_ROOM_FX.minFrequencyMs);
  });

  it('places the wand tip ground-relative in front view (x matches WAND_TIP, y is negative/above)', () => {
    expect(wandTipLocal('front').x).toBe(WAND_TIP.front.x);
    expect(wandTipLocal('front').y).toBeLessThan(0);
  });

  it('places the wand tip ground-relative in side view (x matches the offset, y is negative/above)', () => {
    const { drawn, leftHand } = PROFILE_WAND_GRIP;
    expect(wandTipLocal('side').x).toBe(leftHand.x - drawn.x + WAND_TIP.side.x);
    expect(wandTipLocal('side').y).toBeLessThan(0);
  });
});

describe('coordinate frame fixes (ground-relative conversions)', () => {
  it('wandTipLocal returns NEGATIVE y (above her feet, in composite-local up = world down)', () => {
    expect(wandTipLocal('front').y).toBeLessThan(0);
    expect(wandTipLocal('side').y).toBeLessThan(0);
  });

  it('lanternFloatLocal returns NEGATIVE y (above her feet)', () => {
    expect(lanternFloatLocal('front').y).toBeLessThan(0);
    expect(lanternFloatLocal('side').y).toBeLessThan(0);
  });

  it('pixieDustLocal returns NEGATIVE y (above her feet)', () => {
    expect(pixieDustLocal('front').y).toBeLessThan(0);
    expect(pixieDustLocal('side').y).toBeLessThan(0);
  });

  it('wingTipLocal returns ground-relative y, confirmed regression test: front wings.leaf wingtip y matches historical -296', () => {
    // wingTipLocal('wings.leaf', 'front') y should be near -296, the hand-tuned anchor value.
    // This is a regression test: had the bug not been caught, this would have been ~260 (almost at her feet).
    // The tolerance here is 2 pixels, allowing for rounding in the pivot calculation.
    const tips = wingTipLocal('wings.leaf', 'front');
    expect(Math.abs(tips[1].y - (-296))).toBeLessThan(3);
  });

  it('wingTipLocal returns different tips for small and large variants (not pinned to the biggest)', () => {
    const small = wingTipLocal('wings.leaf', 'front')[1];
    const big = wingTipLocal('wings.dragonfly', 'front')[1];
    expect(big.x).toBeGreaterThan(small.x);
  });

  it('wingTipLocal side view returns exactly one point with NEGATIVE x (behind her back, not on her spine)', () => {
    const side = wingTipLocal('wings.leaf', 'side');
    expect(side).toHaveLength(1);
    expect(side[0].x).toBeLessThan(0);
    expect(side[0].y).toBeLessThan(0);
  });
});

describe('startWingArcFx view handling', () => {
  it('starts two mirrored streams in front view (one for each side of the symmetric wing art)', () => {
    const calls: Array<{ x: number; y: number }> = [];
    const fx = { stream: (_p: unknown, _k: unknown, _f: unknown, x: number, y: number) => { calls.push({ x, y }); return { stop: () => {} }; } } as unknown as Parameters<typeof startWingArcFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    // 'element.wind' is a valid element that has fx, 'wings.leaf' is the wings variant id for the per-variant tips
    startWingArcFx(fx, parent, { x: 100, y: 500 }, 'element.wind', 'wings.leaf', 10, 1, 1, 'front');
    expect(calls).toHaveLength(2);
    expect(calls[0].x).toBeLessThan(100);
    expect(calls[1].x).toBeGreaterThan(100);
  });

  it('collapses to a single stream at the near wingtip in side view (not centred on her spine)', () => {
    const calls: Array<{ x: number; y: number }> = [];
    const fx = { stream: (_p: unknown, _k: unknown, _f: unknown, x: number, y: number) => { calls.push({ x, y }); return { stop: () => {} }; } } as unknown as Parameters<typeof startWingArcFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    startWingArcFx(fx, parent, { x: 100, y: 500 }, 'element.wind', 'wings.leaf', 10, 1, 1, 'side');
    expect(calls).toHaveLength(1);
    // wingTipLocal('wings.leaf', 'side') returns a point with negative x (behind her back), scaled by 1 (the scale parameter)
    expect(calls[0].x).toBeLessThan(100);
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

  it('makes particles live longer at normal, per WS_PARTICLE_QUALITY.lifespanScale (playtest: "more cool")', () => {
    setParticleQuality('normal');
    expect(qualityScaledLifespan(1000)).toBe(Math.round(1000 * WS_PARTICLE_QUALITY.lifespanScale.normal));
    expect(qualityScaledLifespan(1000)).toBeGreaterThan(1000);
  });

  it('shortens lifespan a little further for light, on top of its count thinning', () => {
    setParticleQuality('light');
    expect(qualityScaledLifespan(1000)).toBe(Math.round(1000 * WS_PARTICLE_QUALITY.lifespanScale.light));
    expect(qualityScaledLifespan(1000)).toBeLessThan(1000);
  });

  it('never returns a lifespan below 1ms, however small the input', () => {
    setParticleQuality('light');
    expect(qualityScaledLifespan(0)).toBeGreaterThanOrEqual(1);
  });
});

describe('pixie dust anchor', () => {
  it('resolves to the equipped Extra ground-relative to her feet (x matches OFFHAND, y is negative/above)', () => {
    expect(pixieDustLocal('front').x).toBe(OFFHAND.front.x);
    expect(pixieDustLocal('front').y).toBeLessThan(0);
    expect(pixieDustLocal('side').x).toBe(OFFHAND.side.x);
    expect(pixieDustLocal('side').y).toBeLessThan(0);
  });
});

describe('lantern float anchor', () => {
  it('resolves to the lantern ground-relative to her feet (x matches LANTERN_FLOAT, y is negative/above)', () => {
    expect(lanternFloatLocal('front').x).toBe(LANTERN_FLOAT.front.x);
    expect(lanternFloatLocal('front').y).toBeLessThan(0);
    expect(lanternFloatLocal('side').x).toBe(LANTERN_FLOAT.side.x);
    expect(lanternFloatLocal('side').y).toBeLessThan(0);
  });
});

describe('wand neutral fallback', () => {
  it('shows a sparkle at the tip when no Element is equipped, instead of nothing', () => {
    const fx = { stream: () => ({ stop: () => {}, setPos: () => {} }) } as unknown as Parameters<typeof startElementFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    expect(startElementFx(fx, parent, { x: 0, y: 0 }, undefined, ELEMENT_FX_DEFAULTS)).toBeNull();
    expect(startElementFx(fx, parent, { x: 0, y: 0 }, undefined, ELEMENT_FX_DEFAULTS, { fallback: WAND_NEUTRAL_FX })).not.toBeNull();
    expect(startElementFx(fx, parent, { x: 0, y: 0 }, 'not-a-real-element', ELEMENT_FX_DEFAULTS, { fallback: WAND_NEUTRAL_FX })).not.toBeNull();
  });

  it("still prefers the equipped element's own look when one is equipped", () => {
    const seen: string[] = [];
    const fx = { stream: (_p: unknown, kind: string) => { seen.push(kind); return { stop: () => {}, setPos: () => {} }; } } as unknown as Parameters<typeof startElementFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    startElementFx(fx, parent, { x: 0, y: 0 }, 'element.wind', ELEMENT_FX_DEFAULTS, { fallback: WAND_NEUTRAL_FX });
    expect(seen).toEqual(['leaves']); // element.wind's own fx kind (elementArt.ts), not the neutral fallback's 'sparkle'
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
