import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { NUMBERRANCH, PASTURE_VIEW } from '../config';
import { project } from '../logic/view';
import { PastureCamera } from './PastureCamera';

const rider = (x: number, y: number) => ({ x, y, angle: 0, speed: 0, vx: 0, vy: 0 });

test.each([16 / 9, 8 / 9])('north-up projection matches ground targeting at aspect %f', aspect => {
  const view = new PastureCamera();
  const riders = [rider(2800, 2900), rider(3200, 3300)];
  view.update(riders, aspect, 0.016, { angle: 55, zoom: 20 });
  for (const point of [...riders, rider(3050, 3140)]) {
    const screen = project(view.viewport, point);
    const projected = new Vector3(point.x / PASTURE_VIEW.units, 0, point.y / PASTURE_VIEW.units).project(view.camera);
    expect((projected.x + 1) * view.viewport.width / 2).toBeCloseTo(screen.x, 4);
    expect((1 - projected.y) * view.viewport.height / 2).toBeCloseTo(screen.y, 4);
  }
  const right = project(view.viewport, rider(3100, 3100));
  const down = project(view.viewport, rider(2800, 3200));
  expect(right.x).toBeGreaterThan(view.viewport.width / 2);
  expect(down.y).toBeGreaterThan(view.viewport.height / 2);
});

test('centers the pair, sets regroup while zooming out, then smoothly zooms in', () => {
  const view = new PastureCamera();
  const pair = [rider(1000, 1000), rider(1000 + 38 * PASTURE_VIEW.units, 1000)];
  view.update(pair, 16 / 9, 0.016, { angle: 55, zoom: 12 });
  expect(view.viewport.center.x).toBe((pair[0].x + pair[1].x) / 2);
  expect(view.regroup).toBe(true);
  const wideZoom = PASTURE_VIEW.units / view.viewport.zoom;
  expect(wideZoom).toBeGreaterThan(12);
  view.update([rider(1000, 1000)], 16 / 9, 0.1, { angle: 55, zoom: 12 });
  expect(PASTURE_VIEW.units / view.viewport.zoom).toBeLessThan(wideZoom);
  view.update([rider(1000, 1000), rider(1000 + 2 * PASTURE_VIEW.units, 1000)], 16 / 9, 0.1,
    { angle: 55, zoom: 12 });
  expect(view.regroup).toBe(false);
});

test('honors a user zoom of 50 and a straight-down tilt', () => {
  const view = new PastureCamera();
  view.update([rider(1000, 1000)], 16 / 9, 0.016, { angle: 90, zoom: 50 });
  expect(NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units)).toBe(50);
  expect(view.regroup).toBe(false);
});

test('honors a close solo zoom in a narrow portrait pasture', () => {
  const view = new PastureCamera();
  view.update([rider(1000, 1000)], 0.3, 5, { angle: 55, zoom: 5 });
  expect(NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units)).toBeCloseTo(5);
  expect(view.regroup).toBe(false);
});
