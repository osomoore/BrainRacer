import type Phaser from 'phaser';
import { afterEach, describe, expect, it } from 'vitest';
import { WS_ELEMENT_FX, WS_PARTICLE_QUALITY, WS_ROOM_FX } from '../../config';
import { WAND_NEUTRAL_FX } from '../../art/faery/elementArt';
import { LANTERN_FLOAT, LANTERN_FLOAT_DROP, OFFHAND, PROFILE_WAND_GRIP, WAND_TIP } from '../../art/faery/fit';
import { setParticleQuality } from '../../shell/particleQuality';
import {
  ELEMENT_FX_DEFAULTS, clampElementFxCount, clampElementFxSize, elementFxFrequency, lanternFloatLocal,
  lanternGlowTint, measuredWingBox, pixieDustLocal, qualityScaledCount, qualityScaledLifespan,
  splitAmbientCount, startElementFx, startWingArcFx, wandSparkleCount, wandTipLocal, wingArcFrequency,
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

describe('measuredWingBox', () => {
  const rootWith = (left: number, right: number, top: number): Phaser.GameObjects.Container =>
    ({ getBounds: () => ({ left, right, top }) }) as unknown as Phaser.GameObjects.Container;

  it("measures a live rig's box instead of assuming a fixed symmetric width (the 'pinned to the biggest wings' bug)", () => {
    const anchor = { x: 100, y: 500 };
    // A narrow-winged variant: the rig's own bounds sit close to the anchor.
    const narrow = measuredWingBox(rootWith(70, 130, 300), anchor);
    // A wide-winged variant: the rig's own bounds reach much further out.
    const wide = measuredWingBox(rootWith(-100, 300, 200), anchor);
    expect(wide.width).toBeGreaterThan(narrow.width);
    expect(wide.height).toBeGreaterThan(narrow.height);
  });

  it('takes the larger of the two side distances from the anchor, so an off-centre box stays conservative', () => {
    const anchor = { x: 100, y: 500 };
    const box = measuredWingBox(rootWith(40, 110, 400), anchor); // 60 left of anchor, 10 right of anchor
    expect(box.width).toBe(120); // 2 * max(60, 10)
  });

  it('never returns a zero or negative size', () => {
    const anchor = { x: 100, y: 500 };
    const box = measuredWingBox(rootWith(100, 100, 500), anchor);
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
  });
});

describe('startWingArcFx view handling', () => {
  it('starts two mirrored streams in front view (one for each side of the symmetric wing art)', () => {
    const calls: Array<{ x: number; y: number }> = [];
    const fx = { stream: (_p: unknown, _k: unknown, _f: unknown, x: number, y: number) => { calls.push({ x, y }); return { stop: () => {} }; } } as unknown as Parameters<typeof startWingArcFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    startWingArcFx(fx, parent, { x: 100, y: 500 }, { width: 200, height: 300 }, 'element.wind', 10, 1, 'front');
    expect(calls).toHaveLength(2);
    expect(calls[0].x).toBeLessThan(100);
    expect(calls[1].x).toBeGreaterThan(100);
  });

  it('collapses to a single centred stream in side view (one wing sprite, not two) — playtest: "emits from both sides"', () => {
    const calls: Array<{ x: number; y: number }> = [];
    const fx = { stream: (_p: unknown, _k: unknown, _f: unknown, x: number, y: number) => { calls.push({ x, y }); return { stop: () => {} }; } } as unknown as Parameters<typeof startWingArcFx>[0];
    const parent = {} as Phaser.GameObjects.Container;
    startWingArcFx(fx, parent, { x: 100, y: 500 }, { width: 200, height: 300 }, 'element.wind', 10, 1, 'side');
    expect(calls).toHaveLength(1);
    expect(calls[0].x).toBe(100);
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
  it('resolves to the same point the equipped Extra is actually drawn at (OFFHAND, fit.ts)', () => {
    expect(pixieDustLocal('front')).toEqual(OFFHAND.front);
    expect(pixieDustLocal('side')).toEqual(OFFHAND.side);
  });
});

describe('lantern float anchor', () => {
  it('resolves to the same point the lantern itself hangs at (LANTERN_FLOAT + its drop, fit.ts)', () => {
    expect(lanternFloatLocal('front')).toEqual({ x: LANTERN_FLOAT.front.x, y: LANTERN_FLOAT.front.y + LANTERN_FLOAT_DROP });
    expect(lanternFloatLocal('side')).toEqual({ x: LANTERN_FLOAT.side.x, y: LANTERN_FLOAT.side.y + LANTERN_FLOAT_DROP });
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
