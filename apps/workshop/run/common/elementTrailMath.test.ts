import { describe, expect, it } from 'vitest';
import { streamFrequency, wandSparkleCount, wingAnchors, wingTrailFrequency } from './elementTrailMath';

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
