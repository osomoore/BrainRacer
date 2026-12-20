import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { PASTURE_VIEW } from '../config';
import { project } from '../logic/view';
import { PastureCamera } from './PastureCamera';

test.each([
  [16 / 9, 30, 5],
  [16 / 9, 60, 11],
  [8 / 9, 75, 27],
  [8 / 9, 90, 50],
])('ranch targeting matches the ground projection at aspect %f, angle %i°, zoom %i', (aspect, angle, zoom) => {
  const rider = { x: 2800, y: 2900, angle: 1.4, speed: 0, vx: 0, vy: 0 };
  const view = new PastureCamera(rider.angle);
  view.update(rider, aspect, 0, { angle: 60, zoom: 11 });
  view.update({ ...rider, angle: -1.2 }, aspect, 0.05, { angle, zoom });
  const { viewport, camera } = view;
  for (const point of [rider, { x: 2470, y: 3170 }, { x: 3240, y: 2910 }]) {
    const screen = project(viewport, point);
    const projected = new Vector3(point.x / PASTURE_VIEW.units, 0, point.y / PASTURE_VIEW.units).project(camera);
    expect((projected.x + 1) * viewport.width / 2).toBeCloseTo(screen.x);
    expect((1 - projected.y) * viewport.height / 2).toBeCloseTo(screen.y);
  }
});
