import { describe, expect, it } from 'vitest';
import { resolveCircleCircle, resolveCircleSegment, SpatialGrid } from './collision';
import { createHorse, type HorseTuning } from './horse';
import { resolveRideCollisions, type RideCollisionOptions } from './rideCollisions';
import { Rng } from '../../../src/core/rng';
import type { RiderState } from './rider';
import type { Circle, MovingCircle } from './types';

const cfg: HorseTuning = {
  radiusBase: 20, radiusPerNumber: 0, maxRadius: 20, speedBase: 200, speedPerNumber: 0, maxSpeed: 200,
  fleeSpeedMult: 1.2, turnRateRad: 5, grazeSec: [2, 4], walkSec: [1, 3], wanderReach: 100,
  fleeSec: 2, threatRadius: 100, separationRadius: 60, separationStrength: 1, escapeSec: 2, mass: 2,
  accel: 1700, stopDecel: 1900,
};
const options: RideCollisionOptions = {
  riderRadius: 10, riderMass: 3, obstacleMass: 1e6, obstacleRadiusMax: 64, obstaclePadding: 8,
  worldWidth: 500, worldHeight: 500,
};
const rider = (x: number, y: number, vx = 0, vy = 0): RiderState => ({ x, y, vx, vy, angle: 0, speed: 250 });

describe('resolveRideCollisions', () => {
  it('preserves free riding velocity for gait, camera zoom and training distance', () => {
    const riders = [rider(100, 100, 300, -400)];
    resolveRideCollisions(riders, [], new SpatialGrid(100), new SpatialGrid(100), [], 0.02, options);
    expect(riders[0].vx).toBeCloseTo(300);
    expect(riders[0].vy).toBeCloseTo(-400);
  });

  it('preserves rider-only collision positions and realized velocity', () => {
    const riders = [rider(0, 0, 10, 0), rider(15, 0, -10, 0)];
    const old = riders.map((r) => ({ x: r.x - r.vx * 0.5, y: r.y - r.vy * 0.5 }));
    const circles: MovingCircle[] = riders.map((r) => ({ ...r, radius: options.riderRadius, mass: options.riderMass }));
    resolveCircleCircle(circles[0], circles[1]);
    const obstacle: Circle = { x: 80, y: 0, radius: 25 };
    const grid = new SpatialGrid<Circle>(100); grid.build([obstacle]);
    for (const c of circles) {
      for (const o of grid.queryRadius(c.x, c.y, options.riderRadius + 64 + 8)) {
        resolveCircleCircle(c, { ...o, vx: 0, vy: 0, mass: options.obstacleMass });
      }
      resolveCircleSegment(c, { ax: 0, ay: 100, bx: 100, by: 100 });
    }
    const emptyHorseGrid = new SpatialGrid<ReturnType<typeof createHorse>>(100);
    resolveRideCollisions(riders, [], emptyHorseGrid, grid, [{ ax: 0, ay: 100, bx: 100, by: 100 }], 0.5, options);
    expect(riders.map(({ x, y }) => [x, y])).toEqual(circles.map(({ x, y }) => [x, y]));
    expect(riders.map(({ vx, vy }) => [vx, vy])).toEqual(riders.map((r, i) => [(r.x - old[i].x) / 0.5, (r.y - old[i].y) / 0.5]));
  });

  it('hard-resolves rider/horse and roped/horse contacts, and terrain for horses', () => {
    const riders = [rider(100, 100)];
    const h1 = createHorse(new Rng(1), 1, 2, { x: 115, y: 100 }, cfg); h1.ropeOwner = 0;
    const horses = [h1];
    const hg = new SpatialGrid<typeof h1>(100); hg.build(horses);
    const obstacles: Circle[] = [{ x: 200, y: 100, radius: 25 }];
    const og = new SpatialGrid<Circle>(100); og.build(obstacles);
    resolveRideCollisions(riders, horses, hg, og, [], 0.1, options);
    expect(Math.hypot(riders[0].x - h1.x, riders[0].y - h1.y)).toBeGreaterThanOrEqual(30 - 1e-8);

    const other = createHorse(new Rng(4), 4, 2, { x: 115, y: 200 }, cfg);
    const roped = createHorse(new Rng(3), 3, 2, { x: 140, y: 200 }, cfg); roped.ropeOwner = 0;
    const pair = [other, roped]; hg.build(pair); og.clear();
    resolveRideCollisions([], pair, hg, og, [], 0.1, options);
    expect(Math.hypot(roped.x - other.x, roped.y - other.y)).toBeGreaterThanOrEqual(40 - 1e-8);
    expect(roped.speed).toBe(0);
    const terrainHorse = createHorse(new Rng(5), 5, 2, { x: 160, y: 200 }, cfg);
    hg.build([terrainHorse]); og.build([{ x: 160, y: 200, radius: 25 }]);
    resolveRideCollisions([], [terrainHorse], hg, og, [], 0.1, options);
    expect(Math.hypot(terrainHorse.x - 160, terrainHorse.y - 200)).toBeGreaterThanOrEqual(45 - 1e-3);
  });
});
