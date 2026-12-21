/** One ordered collision pass shared by riders and horses; pure and Phaser-free. */
import { resolveCircleCircle, resolveCircleSegment, SpatialGrid } from './collision';
import type { RiderState } from './rider';
import type { Circle, MovingCircle, Segment } from './types';
import type { Horse } from './horse';

export interface RideCollisionOptions {
  riderRadius: number;
  riderMass: number;
  obstacleMass: number;
  obstacleRadiusMax: number;
  obstaclePadding: number;
  unbounded?: boolean;
  worldWidth: number;
  worldHeight: number;
  /** Riders currently clearing a small prop with a dexterity jump. */
  jumpingProps?: ReadonlyMap<number, Circle>;
}

/**
 * Resolve rider pairs, rider/horse pairs, roped-horse pairs, then solid terrain for each mover.
 * Loose horses only separate via AI. With no horses, the rider pair/obstacle/cliff order is exactly
 * the stage-one order. World bounds apply to horses only; riders retain the existing open edge.
 */
export function resolveRideCollisions(
  riders: RiderState[],
  horses: Horse[],
  horseGrid: SpatialGrid<Horse>,
  obstacleGrid: SpatialGrid<Circle>,
  cliffs: readonly Segment[],
  dt: number,
  options: RideCollisionOptions,
): void {
  // Riders have already advanced by their commanded displacement; include that motion
  // as well as collision push-out when reporting the realized velocity.
  const startRiders = riders.map(({ x, y, vx, vy }) => ({ x: x - vx * dt, y: y - vy * dt }));
  const riderCircles: MovingCircle[] = riders.map((r) => ({
    x: r.x, y: r.y, vx: r.vx, vy: r.vy, radius: options.riderRadius, mass: options.riderMass,
  }));

  // Preserve existing rider collision order.
  for (let i = 0; i < riderCircles.length; i++) {
    for (let j = i + 1; j < riderCircles.length; j++) resolveCircleCircle(riderCircles[i], riderCircles[j]);
  }

  const maxHorseRadius = horses.reduce((radius, horse) => Math.max(radius, horse.radius), 0);
  const roped = horses.filter((horse) => horse.ropeOwner !== null);
  // Two stable pair sweeps handle a rider touching a roped horse that is also touching another horse.
  // The pass count is fixed, so work remains bounded by the broadphase candidates.
  for (let sweep = 0; sweep < 2; sweep++) {
    // Rider-to-horse contact, queried through the horse broadphase.
    for (const rider of riderCircles) {
      const reach = rider.radius + maxHorseRadius;
      for (const horse of horseGrid.queryRadius(rider.x, rider.y, reach)) {
        resolveCircleCircle(rider, horse);
      }
    }
    // Deduplicate pairs of roped horses. A loose horse is always the second member of a pair.
    for (const horse of roped) {
      for (const other of horseGrid.queryRadius(horse.x, horse.y, horse.radius + maxHorseRadius)) {
        if (other.ropeOwner === null || other.id > horse.id) {
          resolveCircleCircle(horse, other);
        }
      }
    }
  }

  // Rider terrain follows all rider pairs as before. Then all active horses resolve terrain.
  const resolveTerrain = (circle: MovingCircle, isHorse: boolean, jumpingProp?: Circle): void => {
    for (const obstacle of obstacleGrid.queryRadius(circle.x, circle.y, circle.radius + options.obstacleRadiusMax + options.obstaclePadding)) {
      if (obstacle === jumpingProp) continue;
      const fixed: MovingCircle = { x: obstacle.x, y: obstacle.y, radius: obstacle.radius, vx: 0, vy: 0, mass: options.obstacleMass };
      resolveCircleCircle(circle, fixed);
    }
    for (const cliff of cliffs) resolveCircleSegment(circle, cliff);
    if (isHorse && !options.unbounded) {
      circle.x = Math.max(circle.radius, Math.min(options.worldWidth - circle.radius, circle.x));
      circle.y = Math.max(circle.radius, Math.min(options.worldHeight - circle.radius, circle.y));
    }
  };
  for (const [index, circle] of riderCircles.entries()) {
    resolveTerrain(circle, false, options.jumpingProps?.get(index));
  }
  for (const horse of horses) resolveTerrain(horse, true);

  riders.forEach((rider, i) => {
    rider.x = riderCircles[i].x; rider.y = riderCircles[i].y;
    rider.vx = dt > 0 ? (rider.x - startRiders[i].x) / dt : 0;
    rider.vy = dt > 0 ? (rider.y - startRiders[i].y) / dt : 0;
  });
  for (const horse of horses) {
    horse.vx = dt > 0 ? (horse.x - horse.frameX) / dt : 0;
    horse.vy = dt > 0 ? (horse.y - horse.frameY) / dt : 0;
  }
}
