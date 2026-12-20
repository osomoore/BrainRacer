import { expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { HORSE, LASSO, TOUCH } from '../config';
import { createHorse } from './horse';
import { inThrowRange, stepTug } from './lasso';
import { flickTarget, readFlick, tappedHorse } from './targeting';
import { project, unproject, type Viewport } from './view';

const VIEW: Viewport = { center: { x: 40, y: 60 }, width: 960, height: 1080, zoom: 1.15, rotation: Math.PI / 2 };

it('round-trips taps and selects by screen direction on a rotated pane', () => {
  const rng = new Rng(4);
  const rider = VIEW.center;
  const left = createHorse(rng, 1, 1, { x: 40, y: 180 }, HORSE);
  const right = createHorse(rng, 2, 2, { x: 40, y: -60 }, HORSE);
  const tap = unproject(VIEW, project(VIEW, right));
  expect(tappedHorse([left, right], tap, () => true)).toBe(right);
  expect(tappedHorse([left, right], tap, (horse) => horse === left)).toBeUndefined();
  expect(flickTarget([left, right], left, rider, VIEW, { x: 1, y: 0 })).toBe(right);
  expect(flickTarget([left, right], right, rider, VIEW, { x: -1, y: 0 })).toBe(left);
});

it('requires a return to center between stick flicks', () => {
  const right = { x: 1, y: 0 };
  const flick = readFlick(true, right);
  expect(flick.direction).toEqual(right);
  expect(readFlick(flick.armed, right).direction).toBeNull();
  expect(readFlick(flick.armed, { x: 0.3, y: 0 }).armed).toBe(false);
  expect(readFlick(flick.armed, { x: 0, y: 0 }).armed).toBe(true);
});

it('gives high numbers a tighter tug radius and a stronger drain', () => {
  const rider = { x: 0, y: 0 };
  const low = { x: 245, y: 0, radius: 50, number: 1 };
  const high = { ...low, number: 144 };
  expect(inThrowRange(rider, low)).toBe(true);
  expect(inThrowRange(rider, { ...low, x: 700 })).toBe(false);
  expect(stepTug(rider, low, LASSO.initialProgress, 0.1)).toBeGreaterThan(LASSO.initialProgress);
  expect(stepTug(rider, high, LASSO.initialProgress, 0.1)).toBeLessThan(LASSO.initialProgress);
  expect(stepTug(rider, { ...low, x: 700 }, 0.1, 1)).toBe(0);
  expect(stepTug(rider, { ...low, x: 100 }, 0.9, 1)).toBe(1);
});

it('lets pull taps build rope progress with a capped cadence and gentle decay', () => {
  const horse = { x: 120, y: 0, radius: 50, number: 4 };
  const first = stepTug({ x: 0, y: 0 }, horse, 0.3, 0.02, true, true, 0);
  expect(first.progress).toBeGreaterThan(0.3);
  const tooSoon = stepTug({ x: 0, y: 0 }, horse, first.progress, 0.02, true, true, first.cooldown);
  expect(tooSoon.progress).toBeLessThan(first.progress);
  const afterDecay = stepTug({ x: 0, y: 0 }, horse, first.progress, 0.3, true, false, 0);
  expect(afterDecay.progress).toBeCloseTo(first.progress - TOUCH.pullDecayPerSec * 0.3);
});
