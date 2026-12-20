import { describe, expect, it } from 'vitest';
import { LASSO } from '../config';
import { castThrow, caughtByThrow, inThrowRange, nearestOnThrow, pullHorse, stepTugBar } from './lasso';

const RIDER = { x: 0, y: 0, angle: 0 };
const ahead = (distance: number, radius = 50) => ({ x: distance, y: 0, radius });

describe('throw-ahead lassoing', () => {
  it('catches a horse dead ahead inside range', () => {
    const rope = castThrow(RIDER);
    expect(caughtByThrow(rope, ahead(300))).toBe(true);
  });

  it('misses a horse just outside the 5-length range', () => {
    const rope = castThrow(RIDER);
    expect(caughtByThrow(rope, ahead(LASSO.rangePx + 1))).toBe(false);
    expect(caughtByThrow(rope, ahead(LASSO.rangePx - 1))).toBe(true);
  });

  it('misses a horse just outside the loop cone', () => {
    const rope = castThrow(RIDER);
    const radius = 50;
    const justIn = { x: 300, y: LASSO.loopRadius + radius - 1, radius };
    const justOut = { x: 300, y: LASSO.loopRadius + radius + 1, radius };
    expect(caughtByThrow(rope, justIn)).toBe(true);
    expect(caughtByThrow(rope, justOut)).toBe(false);
  });

  it('catches a bigger-radius horse at a wider offset', () => {
    const rope = castThrow(RIDER);
    const bigOffset = { x: 300, y: LASSO.loopRadius + 10, radius: 11 };
    const smallOffset = { ...bigOffset, radius: 9 };
    expect(caughtByThrow(rope, bigOffset)).toBe(true);
    expect(caughtByThrow(rope, smallOffset)).toBe(false);
  });

  it('picks the nearest of two horses along the ray', () => {
    const rope = castThrow(RIDER);
    const near = ahead(200);
    const far = ahead(400);
    expect(nearestOnThrow(rope, [far, near], () => true)).toBe(near);
    expect(nearestOnThrow(rope, [near, far], () => true)).toBe(near);
  });

  it('ignores ineligible horses even when they would otherwise be caught', () => {
    const rope = castThrow(RIDER);
    const horse = ahead(200);
    expect(nearestOnThrow(rope, [horse], () => false)).toBeUndefined();
  });

  it('reach scales both the throw range and the plain range check', () => {
    expect(inThrowRange({ x: 0, y: 0 }, ahead(LASSO.rangePx + 10), 1)).toBe(false);
    expect(inThrowRange({ x: 0, y: 0 }, ahead(LASSO.rangePx + 10), 1.5)).toBe(true);
    const rope = castThrow(RIDER, 1.5);
    expect(caughtByThrow(rope, ahead(LASSO.rangePx + 10))).toBe(true);
  });
});

describe('the distance-driven tug bar', () => {
  it('fills under 2 lengths', () => {
    const progress = stepTugBar(LASSO.fillRangePx - 1, 1, 0.5, 0.1);
    expect(progress).toBeGreaterThan(0.5);
  });

  it('holds in the dead band between 2 and 4 lengths', () => {
    const mid = (LASSO.fillRangePx + LASSO.holdRangePx) / 2;
    const progress = stepTugBar(mid, 1, 0.5, 0.5);
    expect(progress).toBe(0.5);
  });

  it('drains past 4 lengths', () => {
    const progress = stepTugBar(LASSO.holdRangePx + 1, 1, 0.5, 0.1);
    expect(progress).toBeLessThan(0.5);
  });

  it('snaps to 0 and clamps at 1', () => {
    expect(stepTugBar(LASSO.holdRangePx + 50, 144, 0.1, 1)).toBe(0);
    expect(stepTugBar(10, 1, 0.95, 1)).toBe(1);
  });

  it('fills slower and drains faster for a higher horse number', () => {
    const lowFill = stepTugBar(10, 1, 0.5, 0.1);
    const highFill = stepTugBar(10, 144, 0.5, 0.1);
    expect(highFill - 0.5).toBeLessThan(lowFill - 0.5);
    const lowDrain = stepTugBar(500, 1, 0.5, 0.1);
    const highDrain = stepTugBar(500, 144, 0.5, 0.1);
    expect(0.5 - highDrain).toBeGreaterThan(0.5 - lowDrain);
  });

  it('a better grip softens the drain but not the fill', () => {
    const drainBase = stepTugBar(500, 50, 0.5, 0.1, 1);
    const drainGripped = stepTugBar(500, 50, 0.5, 0.1, 2);
    expect(0.5 - drainGripped).toBeLessThan(0.5 - drainBase);
    const fillBase = stepTugBar(10, 50, 0.5, 0.1, 1);
    const fillGripped = stepTugBar(10, 50, 0.5, 0.1, 2);
    expect(fillGripped).toBe(fillBase);
  });
});

describe('pulling a roped horse', () => {
  it('closes distance and slows the horse without touching bar progress directly', () => {
    const horse = { x: 200, y: 0, speed: 300 };
    pullHorse({ x: 0, y: 0 }, horse);
    expect(horse.x).toBeLessThan(200);
    expect(horse.x).toBeGreaterThanOrEqual(0);
    expect(horse.speed).toBeLessThan(300);
  });

  it('never pulls a horse past the rider', () => {
    const horse = { x: 5, y: 0, speed: 100 };
    pullHorse({ x: 0, y: 0 }, horse);
    expect(horse.x).toBeGreaterThanOrEqual(0);
  });
});
