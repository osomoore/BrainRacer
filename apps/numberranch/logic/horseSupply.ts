import type { Rng } from '../../../src/core/rng';
import { HORSE, RIDE } from '../config';
import { circlesOverlap, closestPointOnSegment } from './collision';
import { radiusForHorse } from './horse';
import type { Circle, Vec2 } from './types';
import { inView, unproject, type Viewport } from './view';
import type { WorldLayout } from './worldGen';

export function validPosition(world: WorldLayout, point: Vec2, radius: number, occupied: readonly Circle[]): boolean {
  const circle = { ...point, radius: radius + HORSE.spawnClear };
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || (!world.unbounded && (point.x < circle.radius || point.y < circle.radius
    || point.x > world.width - circle.radius || point.y > world.height - circle.radius))) return false;
  if (occupied.some((other) => circlesOverlap(circle, other))
    || world.rocks.some((other) => circlesOverlap(circle, other))
    || world.cacti.some((other) => circlesOverlap(circle, other))) return false;
  return world.cliffs.every((cliff) => {
    const nearest = closestPointOnSegment(point, cliff);
    return Math.hypot(point.x - nearest.x, point.y - nearest.y) >= circle.radius;
  });
}

export function ambientPosition(rng: Rng, world: WorldLayout, number: number, occupied: readonly Circle[],
  near?: Vec2, spread: readonly [number, number] = HORSE.initialSpread,
  accept: (point: Vec2) => boolean = () => true): Vec2 | undefined {
  if (world.unbounded && !near) return undefined;
  const radius = radiusForHorse(number, HORSE);
  for (let i = 0; i < HORSE.spawnAttempts; i++) {
    let point: Vec2;
    if (near) {
      const angle = rng.range(-Math.PI, Math.PI);
      const distance = rng.range(...spread);
      point = { x: near.x + Math.cos(angle) * distance, y: near.y + Math.sin(angle) * distance };
    } else {
      point = { x: rng.range(radius, world.width - radius), y: rng.range(radius, world.height - radius) };
    }
    if (validPosition(world, point, radius, occupied) && accept(point)) return point;
  }
}

/** Search outward from the visible border, starting ahead and sweeping to either side.
 * Use the actual rotated view so an answer is offscreen without being farther away than needed. */
export function supplyPosition(rng: Rng, world: WorldLayout, number: number, occupied: readonly Circle[],
  view: Viewport, near?: Vec2, accept: (point: Vec2) => boolean = () => true): Vec2 | undefined {
  const radius = radiusForHorse(number, HORSE);
  if (near) {
    for (let i = 0; i < HORSE.spawnAttempts; i++) {
      const angle = rng.range(-Math.PI, Math.PI);
      const distance = rng.range(radius + HORSE.spawnClear, HORSE.answerRingSpacing * HORSE.answerRingAttempts);
      const point = { x: near.x + Math.cos(angle) * distance, y: near.y + Math.sin(angle) * distance };
      if (validPosition(world, point, radius, occupied) && accept(point) && !inView(view, { ...point, radius }, HORSE.spawnViewMargin)) return point;
    }
  }
  const halfW = view.width / 2;
  const halfH = view.height / 2;
  const pad = (radius + HORSE.spawnViewMargin) * view.zoom;
  const angleStep = (Math.PI * 2) / HORSE.answerSpokes;
  const firstAngle = -Math.PI / 2 + rng.range(-angleStep, angleStep);
  for (let ring = 0; ring < HORSE.answerRingAttempts; ring++) {
    for (let i = 0; i < HORSE.answerSpokes; i++) {
      const angle = firstAngle + Math.ceil(i / 2) * angleStep * (i % 2 ? 1 : -1);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const distance = Math.min((halfW + pad) / Math.abs(dx), (halfH + pad) / Math.abs(dy))
        + ring * HORSE.answerRingSpacing * view.zoom;
      const point = unproject(view, { x: halfW + dx * distance, y: halfH + dy * distance });
      const horse = { ...point, radius };
      if (validPosition(world, point, radius, occupied) && accept(point) && !inView(view, horse)) return point;
    }
  }
  if (world.unbounded) return undefined;
  // A corner or obstacle can block the nearest edge. Keep the fallback offscreen too.
  for (let i = 0; i < HORSE.spawnAttempts; i++) {
    const point = { x: rng.range(radius, world.width - radius), y: rng.range(radius, world.height - radius) };
    if (validPosition(world, point, radius, occupied) && accept(point) && !inView(view, { ...point, radius })) return point;
  }
}

export function riderCircles(riders: readonly Vec2[]): Circle[] {
  return riders.map((rider) => ({ x: rider.x, y: rider.y, radius: RIDE.radius }));
}
