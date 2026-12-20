import { expect, test } from 'vitest';
import { PASTURE_VIEW } from '../config';
import { limitSharedMove, requiredSharedZoom, RIDER_FRAME_RESERVE } from './framing';

const r = (x: number, y: number) => ({ x, y, angle: 0, speed: 0, vx: 0, vy: 0 });

test('shared zoom accounts for aspect and safe rider reserve', () => {
  const pair = [r(0, 0), r(10 * PASTURE_VIEW.units, 10 * PASTURE_VIEW.units)];
  expect(requiredSharedZoom(pair, 1, 8)).toBeCloseTo(10 + 2 * RIDER_FRAME_RESERVE);
  expect(requiredSharedZoom(pair, 0.5, 8)).toBe(26);
});

test('limitSharedMove preserves inward movement and softens diagonal outward movement', () => {
  const settings = { angle: 55, zoom: 26 };
  const unit = PASTURE_VIEW.units;
  const pair = [r(0, 0), r((26 - 2 * RIDER_FRAME_RESERVE) * unit, (26 - 2 * RIDER_FRAME_RESERVE) * unit)];
  expect(limitSharedMove(pair, 1, { x: -100, y: -100 }, 1, settings)).toEqual({ x: -100, y: -100 });
  const outward = limitSharedMove(pair, 1, { x: 500, y: 500 }, 1, settings);
  expect(outward.x).toBe(0);
  expect(outward.y).toBe(0);
});

test('two riders can spread beyond configured zoom before the automatic maximum, then stop there', () => {
  const unit = PASTURE_VIEW.units;
  const aspect = 16 / 9;
  const baseZoom = 12;
  const baseSpan = (baseZoom * aspect - 2 * RIDER_FRAME_RESERVE) * unit;
  const maxSpan = (26 * aspect - 2 * RIDER_FRAME_RESERVE) * unit;
  const atBaseEdge = [r(0, 0), r(baseSpan, 0)];
  const moveOut = limitSharedMove(atBaseEdge, 1, { x: 120, y: 0 }, aspect,
    { angle: 55, zoom: baseZoom });
  expect(moveOut.x).toBe(120);
  const nearMaxEdge = [r(0, 0), r(maxSpan - 50, 0)];
  const settings = { angle: 55, zoom: baseZoom };
  expect(limitSharedMove(nearMaxEdge, 1, { x: 20, y: 0 }, aspect, settings).x).toBeLessThan(20);
  expect(limitSharedMove(nearMaxEdge, 1, { x: 200, y: 0 }, aspect, settings).x).toBeLessThanOrEqual(50);
});

test('limitSharedMove leaves turn or tangential movement available at the span edge', () => {
  const pair = [r(0, 0), r((26 - 2 * RIDER_FRAME_RESERVE) * PASTURE_VIEW.units, 0)];
  expect(limitSharedMove(pair, 1, { x: 400, y: 75 }, 1, { angle: 55, zoom: 26 }))
    .toEqual({ x: 0, y: 75 });
});
