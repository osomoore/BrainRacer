import { describe, expect, it } from 'vitest';
import { Rng } from '../../../src/core/rng';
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
});
