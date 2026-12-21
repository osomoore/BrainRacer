import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { NUMBERRANCH, PASTURE_VIEW, RIDE } from '../config';
import { project } from '../logic/view';
import { PastureCamera } from './PastureCamera';

const rider = (x: number, y: number) => ({ x, y, angle: 0, speed: 0, vx: 0, vy: 0 });

test.each([[16 / 9, 30], [16 / 9, 44], [16 / 9, 45], [16 / 9, 46], [8 / 9, 55], [8 / 9, 90]])(
  'north-up projection matches ground targeting at aspect %f and tilt %i', (aspect, angle) => {
    const view = new PastureCamera();
    const riders = [rider(2800, 2900), rider(3200, 3300)];
    view.update(riders, aspect, 0.016, { angle, zoomAtRest: 20, zoomAtSpeed: 24, riderMaxSpeed: RIDE.maxSpeed });
    for (const point of [...riders, rider(3050, 3140)]) {
      const screen = project(view.viewport, point);
      const projected = new Vector3(point.x / PASTURE_VIEW.units, 0, point.y / PASTURE_VIEW.units).project(view.camera);
      expect((projected.x + 1) * view.viewport.width / 2).toBeCloseTo(screen.x, 4);
      expect((1 - projected.y) * view.viewport.height / 2).toBeCloseTo(screen.y, 4);
    }
    const foot = new Vector3(3100 / PASTURE_VIEW.units, 0, 3100 / PASTURE_VIEW.units);
    const head = foot.clone().setY(1);
    const footY = foot.project(view.camera).y;
    const headY = head.project(view.camera).y;
    if (angle === 90) expect(headY).toBeCloseTo(footY, 8);
    else expect(headY).toBeGreaterThan(footY);

    const right = project(view.viewport, rider(3100, 3100));
    const down = project(view.viewport, rider(2800, 3200));
    expect(right.x).toBeGreaterThan(view.viewport.width / 2);
    expect(down.y).toBeGreaterThan(view.viewport.height / 2);
  });

test('centers the pair, sets regroup while zooming out, then smoothly zooms in', () => {
  const view = new PastureCamera();
  const pair = [rider(1000, 1000), rider(1000 + 38 * PASTURE_VIEW.units, 1000)];
  view.update(pair, 16 / 9, 0.016, { angle: 55, zoomAtRest: 12, zoomAtSpeed: 24, riderMaxSpeed: RIDE.maxSpeed });
  expect(view.viewport.center.x).toBe((pair[0].x + pair[1].x) / 2);
  expect(view.regroup).toBe(true);
  const wideZoom = NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units);
  expect(wideZoom).toBeGreaterThan(24);
  view.update([rider(1000, 1000)], 16 / 9, 0.1, { angle: 55, zoomAtRest: 12, zoomAtSpeed: 24, riderMaxSpeed: RIDE.maxSpeed });
  expect(NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units)).toBeLessThan(wideZoom);
  view.update([rider(1000, 1000), rider(1000 + 2 * PASTURE_VIEW.units, 1000)], 16 / 9, 0.1,
    { angle: 55, zoomAtRest: 12, zoomAtSpeed: 24, riderMaxSpeed: RIDE.maxSpeed });
  expect(view.regroup).toBe(false);
});

test('honors a user zoom of 50 and a straight-down tilt', () => {
  const view = new PastureCamera();
  view.update([rider(1000, 1000)], 16 / 9, 0.016, { angle: 90, zoomAtRest: 50, zoomAtSpeed: 50, riderMaxSpeed: RIDE.maxSpeed });
  expect(NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units)).toBe(50);
  expect(view.regroup).toBe(false);
});

test('honors a close solo zoom in a narrow portrait pasture', () => {
  const view = new PastureCamera();
  view.update([rider(1000, 1000)], 0.3, 5, { angle: 55, zoomAtRest: 5, zoomAtSpeed: 20, riderMaxSpeed: RIDE.maxSpeed });
  expect(NUMBERRANCH.height / (view.viewport.zoom * PASTURE_VIEW.units)).toBeCloseTo(5);
  expect(view.regroup).toBe(false);
});

test('eases out with realized movement and eases back in as a rider slows', () => {
  const camera = new PastureCamera();
  const idle = rider(1000, 1000);
  const settings = { angle: 55, zoomAtRest: 20, zoomAtSpeed: 32, riderMaxSpeed: 800 };
  const moving = { ...idle, vx: settings.riderMaxSpeed };
  const span = () => NUMBERRANCH.height / (camera.viewport.zoom * PASTURE_VIEW.units);
  camera.update([idle], 16 / 9, 0, settings);
  expect(span()).toBeCloseTo(20);
  camera.update([moving], 16 / 9, 1 / 60, settings);
  const first = span();
  expect(first).toBeGreaterThan(20);
  expect(first).toBeLessThan(21);
  camera.update([moving], 16 / 9, 3, settings);
  const full = span();
  expect(full).toBeCloseTo(settings.zoomAtSpeed, 2);
  camera.update([idle], 16 / 9, 1 / 60, settings);
  expect(span()).toBeLessThan(full);
  expect(span()).toBeGreaterThan(first);
  camera.update([idle], 16 / 9, 3, settings);
  expect(span()).toBeCloseTo(20, 2);
});

test('a starter mount at its rated gallop speed reaches the configured gallop zoom', () => {
  const view = new PastureCamera();
  const starter = { ...rider(1000, 1000), speed: 345, vx: 345 };
  view.update([starter], 16 / 9, .016, { angle: 55, zoomAtRest: 20, zoomAtSpeed: 24, riderMaxSpeed: 620,
    mountGallopSpeeds: [345] });
  expect(view.viewport.height / view.viewport.zoom / PASTURE_VIEW.units).toBeCloseTo(24);
});

test('eases regional lift toward two thirds of the remaining gap and restores the base tilt', () => {
  const view = new PastureCamera();
  const settings = { angle: 55, zoomAtRest: 20, zoomAtSpeed: 24, riderMaxSpeed: 620,
    regionalLiftPercent: 200 / 3 };
  const states = [rider(0, 0)];
  view.update(states, 16 / 9, 4, { ...settings, regionalWeight: 1 });
  expect(view.effectiveAngle).toBeCloseTo(55 + (90 - 55) * 2 / 3, 2);
  view.update(states, 16 / 9, 4, { ...settings, regionalWeight: 0 });
  expect(view.effectiveAngle).toBeCloseTo(55, 2);
});
