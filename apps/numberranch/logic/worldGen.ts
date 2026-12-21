/** Seeded ground-plane layout and obstacle placement. */
import type { Rng } from '../../../src/core/rng';
import { closestPointOnSegment } from './collision';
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
  /** Optional terrain feature dimensions; omitted by small hand-built test worlds. */
  grasslandRadius?: number;
  canyon?: CanyonLayout;
}

export interface CanyonLayout { centerX: number; centerY: number; halfLength: number; halfWidth: number; segmentsPerWall: number }

export interface WorldLayout {
  unbounded?: boolean;
  width: number;
  height: number;
  rocks: Circle[];
  cacti: Circle[];
  cliffs: Segment[];
  spawns: { x: number; y: number }[];
  /** Present on generated worlds; absent on legacy hand-built layouts. */
  grassland?: { x: number; y: number; radius: number };
  canyon?: CanyonLayout;
  /** First segment of the paired canyon walls in `cliffs`; used directly by the renderer. */
  canyonCliffStartIndex?: number;
}

function dist(ax: number, ay: number, bx: number, by: number): number { return Math.hypot(ax - bx, ay - by); }

function overlapsAny(x: number, y: number, radius: number, placed: readonly Circle[]): boolean {
  return placed.some((p) => dist(x, y, p.x, p.y) < radius + p.radius + 8);
}

function nearAnySpawn(x: number, y: number, spawns: readonly { x: number; y: number }[], clear: number): boolean {
  return spawns.some((s) => dist(x, y, s.x, s.y) < clear);
}

function distanceToSegment(x: number, y: number, segment: Segment): number {
  const closest = closestPointOnSegment({ x, y }, segment);
  return Math.hypot(x - closest.x, y - closest.y);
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

/** A few straight cliff segments scattered away from the town and spawn points. */
function scatterCliffs(rng: Rng, cfg: WorldGenCfg, protectedPoints: readonly { x: number; y: number }[], canyon?: CanyonLayout): Segment[] {
  const out: Segment[] = [];
  const margin = 200;
  for (let i = 0; i < cfg.cliffCount; i++) {
    for (let attempt = 0; attempt < cfg.placeAttempts; attempt++) {
      const ax = rng.range(margin, cfg.width - margin);
      const ay = rng.range(margin, cfg.height - margin);
      const len = rng.range(cfg.cliffSegLen[0], cfg.cliffSegLen[1]);
      const angle = rng.range(0, Math.PI * 2);
      const bx = ax + Math.cos(angle) * len;
      const by = ay + Math.sin(angle) * len;
      if (bx < margin || bx > cfg.width - margin || by < margin || by > cfg.height - margin) continue;
      const segment = { ax, ay, bx, by };
      if (protectedPoints.some(point => distanceToSegment(point.x, point.y, segment) < cfg.spawnClear)) continue;
      if (canyon && Math.max(Math.min(ax, bx), canyon.centerX - canyon.halfWidth - 280)
        <= Math.min(Math.max(ax, bx), canyon.centerX + canyon.halfWidth + 280)
        && Math.max(Math.min(ay, by), canyon.centerY - canyon.halfLength - 280)
        <= Math.min(Math.max(ay, by), canyon.centerY + canyon.halfLength + 280)) continue;
      out.push(segment);
      break;
    }
  }
  return out;
}

function canyonWalls(canyon: CanyonLayout, count: number): Segment[] {
  const out: Segment[] = [];
  const length = canyon.halfLength * 2 / count;
  for (let i = 0; i < count; i++) {
    const y0 = canyon.centerY - canyon.halfLength + i * length;
    const y1 = canyon.centerY - canyon.halfLength + (i + 1) * length;
    for (const side of [-1, 1]) {
      const x = canyon.centerX + side * canyon.halfWidth;
      out.push({ ax: x, ay: y0, bx: x, by: y1 });
    }
  }
  return out;
}

function placeCanyon(rng: Rng, base: CanyonLayout, cfg: WorldGenCfg,
  protectedPoints: readonly { x: number; y: number }[]): CanyonLayout | undefined {
  const margin = 250;
  const minX = base.halfWidth + margin, maxX = cfg.width - base.halfWidth - margin;
  const minY = base.halfLength + margin, maxY = cfg.height - base.halfLength - margin;
  if (minX > maxX || minY > maxY) return undefined;
  for (let attempt = 0; attempt < cfg.placeAttempts; attempt++) {
    const centerX = Math.max(minX, Math.min(maxX, base.centerX + rng.range(-180, 180)));
    const centerY = Math.max(minY, Math.min(maxY, base.centerY + rng.range(-180, 180)));
    const canyon = { centerX, centerY, halfLength: base.halfLength, halfWidth: base.halfWidth, segmentsPerWall: base.segmentsPerWall };
    const tooClose = protectedPoints.some(point => Math.abs(point.x - centerX) < base.halfWidth + cfg.spawnClear
      && Math.abs(point.y - centerY) < base.halfLength + cfg.spawnClear);
    if (!tooClose) return canyon;
  }
}

export function generateWorld(rng: Rng, cfg: WorldGenCfg): WorldLayout {
  const spawns = spawnPoints(cfg);
  const center = { x: cfg.width / 2, y: cfg.height / 2 };
  const protectedPoints = [...spawns, center];
  const canyon = cfg.canyon ? placeCanyon(rng, cfg.canyon, cfg, protectedPoints) : undefined;
  const rocks = scatterCircles(rng, cfg.rockCount, cfg.rockRadius, cfg, spawns, []);
  const clearCanyon = (items: Circle[]) => canyon ? items.filter(item =>
    Math.abs(item.x - canyon.centerX) > canyon.halfWidth + item.radius + 100
      || Math.abs(item.y - canyon.centerY) > canyon.halfLength + item.radius + 100) : items;
  const safeRocks = clearCanyon(rocks);
  const cacti = clearCanyon(scatterCircles(rng, cfg.cactusCount, cfg.cactusRadius, cfg, spawns, safeRocks));
  const cliffs = scatterCliffs(rng, cfg, protectedPoints, canyon);
  const canyonCliffStartIndex = canyon ? cliffs.length : undefined;
  if (canyon) cliffs.push(...canyonWalls(canyon, canyon.segmentsPerWall));
  return { width: cfg.width, height: cfg.height, rocks: safeRocks, cacti, cliffs, spawns,
    ...(cfg.grasslandRadius ? { grassland: { ...center, radius: cfg.grasslandRadius } } : {}),
    ...(canyon ? { canyon } : {}),
    ...(canyonCliffStartIndex !== undefined ? { canyonCliffStartIndex } : {}),
  };
}
