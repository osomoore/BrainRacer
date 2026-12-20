import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
import { closestPointOnSegment } from './collision';
import { generateWorld, type WorldGenCfg } from './worldGen';

const cfg: WorldGenCfg = {
  width: 3000, height: 3000, spawnClear: 400,
  rockCount: 15, rockRadius: [30, 60],
  cactusCount: 12, cactusRadius: [20, 36],
  cliffCount: 4, cliffSegLen: [300, 600],
  placeAttempts: 40,
};

describe('generateWorld', () => {
  it('is deterministic for the same seed', () => {
    const a = generateWorld(new Rng(42), cfg);
    const b = generateWorld(new Rng(42), cfg);
    expect(a).toEqual(b);
  });

  it('produces a different layout for a different seed', () => {
    const a = generateWorld(new Rng(1), cfg);
    const b = generateWorld(new Rng(2), cfg);
    expect(a.rocks).not.toEqual(b.rocks);
  });

  it('places two spawn points inside the world, apart from each other', () => {
    const world = generateWorld(new Rng(7), cfg);
    expect(world.spawns).toHaveLength(2);
    for (const s of world.spawns) {
      expect(s.x).toBeGreaterThan(0);
      expect(s.x).toBeLessThan(cfg.width);
    }
    expect(Math.hypot(world.spawns[0].x - world.spawns[1].x, world.spawns[0].y - world.spawns[1].y)).toBeGreaterThan(0);
  });

  it('keeps every obstacle clear of both spawn points', () => {
    const world = generateWorld(new Rng(99), cfg);
    for (const obstacle of [...world.rocks, ...world.cacti]) {
      for (const spawn of world.spawns) {
        const d = Math.hypot(obstacle.x - spawn.x, obstacle.y - spawn.y);
        expect(d).toBeGreaterThanOrEqual(cfg.spawnClear);
      }
    }
  });

  it('never overlaps two placed circles', () => {
    const world = generateWorld(new Rng(5), cfg);
    const all = [...world.rocks, ...world.cacti];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y);
        expect(d).toBeGreaterThanOrEqual(all[i].radius + all[j].radius);
      }
    }
  });

  it('keeps cliff endpoints within the world bounds', () => {
    const world = generateWorld(new Rng(11), cfg);
    for (const cliff of world.cliffs) {
      expect(cliff.ax).toBeGreaterThanOrEqual(0);
      expect(cliff.ax).toBeLessThanOrEqual(cfg.width);
      expect(cliff.bx).toBeGreaterThanOrEqual(0);
      expect(cliff.bx).toBeLessThanOrEqual(cfg.width);
    }
  });

  it('creates deterministic central grassland and a clear canyon with paired continuous walls', () => {
    const terrainCfg: WorldGenCfg = {
      ...cfg, width: 6000, height: 6000, spawnClear: 500,
      grasslandRadius: 1900,
      canyon: { centerX: 4620, centerY: 3000, halfLength: 1320, halfWidth: 430, segmentsPerWall: 5 },
    };
    const world = generateWorld(new Rng(77), terrainCfg);
    const otherSeed = generateWorld(new Rng(78), terrainCfg);
    const canyon = world.canyon!;
    expect(world.grassland).toEqual({ x: 3000, y: 3000, radius: 1900 });
    expect(world).toEqual(generateWorld(new Rng(77), terrainCfg));
    expect(otherSeed.canyon).not.toEqual(world.canyon);
    expect(world.canyonCliffStartIndex).toBeDefined();
    const canyonSegments = world.cliffs.slice(world.canyonCliffStartIndex);
    expect(canyonSegments).toHaveLength(canyon.segmentsPerWall * 2);
    for (const segment of canyonSegments) expect(segment.ax).toBe(segment.bx);
    for (const side of [-1, 1]) {
      const wall = canyonSegments.filter(segment => Math.abs(segment.ax - (canyon.centerX + side * canyon.halfWidth)) < 1);
      expect(wall).toHaveLength(canyon.segmentsPerWall);
      for (let index = 1; index < wall.length; index++) expect(wall[index - 1].by).toBe(wall[index].ay);
    }
    const town = { x: terrainCfg.width / 2, y: terrainCfg.height / 2 };
    for (const segment of world.cliffs.slice(0, world.canyonCliffStartIndex)) {
      for (const protectedPoint of [...world.spawns, town]) {
        const closest = closestPointOnSegment(protectedPoint, segment);
        const distance = Math.hypot(protectedPoint.x - closest.x, protectedPoint.y - closest.y);
        expect(distance).toBeGreaterThanOrEqual(terrainCfg.spawnClear);
      }
    }
    for (const obstacle of [...world.rocks, ...world.cacti]) {
      const insidePassage = Math.abs(obstacle.x - canyon.centerX) < canyon.halfWidth + obstacle.radius + 100
        && Math.abs(obstacle.y - canyon.centerY) < canyon.halfLength + obstacle.radius + 100;
      expect(insidePassage).toBe(false);
    }
    for (const segment of canyonSegments) {
      expect(segment.ax).toBeGreaterThan(0);
      expect(segment.ax).toBeLessThan(terrainCfg.width);
      expect(segment.ay).toBeGreaterThan(0);
      expect(segment.by).toBeLessThan(terrainCfg.height);
    }
  });

  it('keeps terrain additions optional for legacy world configs', () => {
    const world = generateWorld(new Rng(9), cfg);
    expect(world.grassland).toBeUndefined();
    expect(world.canyon).toBeUndefined();
  });
});
