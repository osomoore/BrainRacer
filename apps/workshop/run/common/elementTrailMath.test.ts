import { describe, expect, it } from 'vitest';
import { positionedAnchor, scaledAnchor, streamFrequency, wandSparkleCount, wingAnchors, wingTrailFrequency } from './elementTrailMath';

describe('wingAnchors', () => {
  it('mirrors left/right around the centre, both raised above the ground anchor', () => {
    const { left, right } = wingAnchors(390, 449, 0.34, 0.66);
    expect(left.x).toBeCloseTo(-132.6);
    expect(right.x).toBeCloseTo(132.6);
    expect(left.y).toBeCloseTo(right.y);
    expect(left.y).toBeLessThan(0); // raised above the ground line
  });

  it('scales with width/height so a bigger rig gets a wider/taller wake', () => {
    const small = wingAnchors(100, 100, 0.34, 0.66);
    const big = wingAnchors(200, 200, 0.34, 0.66);
    expect(big.right.x).toBeCloseTo(small.right.x * 2);
    expect(big.left.y).toBeCloseTo(small.left.y * 2);
  });
});

describe('streamFrequency', () => {
  it('derives frequency so lifespan/frequency reconstructs the requested count', () => {
    expect(streamFrequency(30, 1500)).toBeCloseTo(50);
    expect(streamFrequency(10, 1000)).toBeCloseTo(100);
  });

  it('never divides by zero or goes negative for a non-positive count', () => {
    expect(Number.isFinite(streamFrequency(0, 1500))).toBe(true);
    expect(streamFrequency(0, 1500)).toBeGreaterThan(0);
    expect(streamFrequency(-5, 1500)).toBeGreaterThan(0);
  });
});

describe('wingTrailFrequency', () => {
  it('halves the frequency math so two emitters together average totalCount', () => {
    // Each side alone averages totalCount/2, so each side's frequency equals streamFrequency(totalCount/2, lifespan).
    expect(wingTrailFrequency(22, 1500)).toBeCloseTo(streamFrequency(11, 1500));
  });
});

describe('scaledAnchor', () => {
  // Regression: run scenarios anchor the element trail at the rig's own `anchor()` points (unscaled design
  // units), then hand them to Fx.stream's `startFollow`, which does NOT scale a follow offset by the followed
  // object's own scale. A fixed design-unit offset at a SMALLER displayed scale overshoots badly in both axes
  // ("really high up and away", playtest) — so the anchor used for the emitter must scale with the rig's
  // actual on-screen scale, not stay a fixed constant.
  it('scales an anchor down when the rig is displayed smaller than design size', () => {
    const anchor = { x: 132, y: -296 };
    const atFullSize = scaledAnchor(anchor, 1, 1);
    const atRunSize = scaledAnchor(anchor, 0.78, 0.78);
    expect(atFullSize).toEqual(anchor);
    expect(Math.abs(atRunSize.x)).toBeLessThan(Math.abs(anchor.x));
    expect(Math.abs(atRunSize.y)).toBeLessThan(Math.abs(anchor.y));
    expect(atRunSize.x).toBeCloseTo(anchor.x * 0.78);
    expect(atRunSize.y).toBeCloseTo(anchor.y * 0.78);
  });

  it('scales x and y independently (non-uniform scale, e.g. a squash/stretch pose)', () => {
    const anchor = { x: 100, y: -200 };
    const scaled = scaledAnchor(anchor, 0.5, 0.9);
    expect(scaled.x).toBeCloseTo(50);
    expect(scaled.y).toBeCloseTo(-180);
  });

  it('leaves a 1:1 scale unchanged', () => {
    const anchor = { x: 58, y: -140 };
    expect(scaledAnchor(anchor, 1, 1)).toEqual(anchor);
  });
});

describe('wandSparkleCount', () => {
  it('is about a third of the wing trail count', () => {
    expect(wandSparkleCount(30)).toBe(10);
    expect(wandSparkleCount(22)).toBe(7);
  });

  it('is never zero, even for a tiny trail count', () => {
    expect(wandSparkleCount(1)).toBeGreaterThanOrEqual(1);
    expect(wandSparkleCount(0)).toBeGreaterThanOrEqual(1);
  });
});


describe('positionedAnchor', () => {
  it('tracks translation, nonuniform scale and rotation in parent coordinates', () => {
    const p = positionedAnchor({ x: -40, y: -100 }, { x: 300, y: 50, scaleX: 0.5, scaleY: 0.8, rotation: Math.PI / 2 });
    expect(p.x).toBeCloseTo(380);
    expect(p.y).toBeCloseTo(30);
  });
});
