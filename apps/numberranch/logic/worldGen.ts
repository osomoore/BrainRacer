/**
 * World first pass (pure, Phaser-free): open grassland with scattered rock/cactus circles and a few
 * cliff segments, generated from a seeded Rng. Placeholder art only — biomes/rivers/day-night come later.
 */
import type { Rng } from '../../../src/core/rng';
import type { Circle, Segment } from './types';

export interface WorldGenCfg {
  width: number;
  height: number;
  spawnClear: number;
  rockCount: number;
  rockRadius: readonly [number, number];
  cactusCount: number;
  cactusRadius: readonly [number, number];
  cliffCount: number;
  cliffSegLen: readonly [number, number];
  placeAttempts: number;
}

export interface WorldLayout {
  width: number;
  height: number;
  rocks: Circle[];
  cacti: Circle[];
  cliffs: Segment[];
  spawns: { x: number; y: number }[];
}

function dist(ax: number, ay: number, bx: number, by: number): number { return Math.hypot(ax - bx, ay - by); }

function overlapsAny(x: number, y: number, radius: number, placed: readonly Circle[]): boolean {
  return placed.some((p) => dist(x, y, p.x, p.y) < radius + p.radius + 8);
}

function nearAnySpawn(x: number, y: number, spawns: readonly { x: number; y: number }[], clear: number): boolean {
  return spawns.some((s) => dist(x, y, s.x, s.y) < clear);
}

/** Two spawn points, well inside the world, far enough apart that split-screen framing has room. */
function spawnPoints(cfg: WorldGenCfg): { x: number; y: number }[] {
  const cx = cfg.width / 2, cy = cfg.height / 2;
  const offset = Math.min(cfg.spawnClear, cfg.width / 4);
  return [{ x: cx - offset, y: cy }, { x: cx + offset, y: cy }];
}

/** Scatters `count` circles with radii in `radiusRange`, avoiding spawn clearance and existing obstacles. */
function scatterCircles(
  rng: Rng, count: number, radiusRange: readonly [number, number], cfg: WorldGenCfg,
  spawns: readonly { x: number; y: number }[], existing: readonly Circle[],
): Circle[] {
  const out: Circle[] = [];
  const margin = radiusRange[1] + 20;
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < cfg.placeAttempts; attempt++) {
      const x = rng.range(margin, cfg.width - margin);
      const y = rng.range(margin, cfg.height - margin);
      const radius = rng.range(radiusRange[0], radiusRange[1]);
      if (nearAnySpawn(x, y, spawns, cfg.spawnClear)) continue;
      if (overlapsAny(x, y, radius, [...existing, ...out])) continue;
      out.push({ x, y, radius });
      break;
    }
  }
  return out;
}

/** A few straight cliff segments scattered away from the spawn points. */
function scatterCliffs(rng: Rng, cfg: WorldGenCfg, spawns: readonly { x: number; y: number }[]): Segment[] {
  const out: Segment[] = [];
  const margin = 200;
  for (let i = 0; i < cfg.cliffCount; i++) {
    for (let attempt = 0; attempt < cfg.placeAttempts; attempt++) {
      const ax = rng.range(margin, cfg.width - margin);
      const ay = rng.range(margin, cfg.height - margin);
      if (nearAnySpawn(ax, ay, spawns, cfg.spawnClear)) continue;
      const len = rng.range(cfg.cliffSegLen[0], cfg.cliffSegLen[1]);
      const angle = rng.range(0, Math.PI * 2);
      const bx = ax + Math.cos(angle) * len;
      const by = ay + Math.sin(angle) * len;
      if (bx < margin || bx > cfg.width - margin || by < margin || by > cfg.height - margin) continue;
      if (nearAnySpawn(bx, by, spawns, cfg.spawnClear)) continue;
      out.push({ ax, ay, bx, by });
      break;
    }
  }
  return out;
}

export function generateWorld(rng: Rng, cfg: WorldGenCfg): WorldLayout {
  const spawns = spawnPoints(cfg);
  const rocks = scatterCircles(rng, cfg.rockCount, cfg.rockRadius, cfg, spawns, []);
  const cacti = scatterCircles(rng, cfg.cactusCount, cfg.cactusRadius, cfg, spawns, rocks);
  const cliffs = scatterCliffs(rng, cfg, spawns);
  return { width: cfg.width, height: cfg.height, rocks, cacti, cliffs, spawns };
}
