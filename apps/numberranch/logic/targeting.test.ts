import { expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { HORSE } from '../config';
import { createHorse } from './horse';
import { tappedHorse } from './targeting';

it('picks the nearest eligible horse under a tap, within slop of its radius', () => {
  const rng = new Rng(4);
  const left = createHorse(rng, 1, 1, { x: 0, y: 0 }, HORSE);
  const right = createHorse(rng, 2, 2, { x: 300, y: 0 }, HORSE);
  expect(tappedHorse([left, right], { x: 300, y: 0 }, () => true)).toBe(right);
  expect(tappedHorse([left, right], { x: 300, y: 0 }, (horse) => horse === left)).toBeUndefined();
  expect(tappedHorse([left, right], { x: 3000, y: 0 }, () => true)).toBeUndefined();
});
