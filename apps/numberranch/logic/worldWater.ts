import { Rng } from '../../../src/core/rng';
import { WORLD_STREAM } from '../config';

export type WorldWaterKind = 'dry' | 'stream' | 'swim' | 'deep' | 'bridge';

export interface WorldWaterSettings {
  regionSize?: number;
  riverWidth?: number;
  waterCoverage?: number;
}

const clamp = (value: number | undefined, fallback: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value!)) : fallback;

export const WATER_BRIDGE_HALF_WIDTH = 205;
const MAX_BANK = 575;
// A straight ride sees a creek before the normal starter reaches a minute,
// even along directions that take longer to reach the next major biome.
const MAX_CREEK_SPACING = 8_000;
const CREEK_HALF_WIDTH = 84;
const CREEK_BANK_WIDTH = 270;
export const REGION_ORIGIN = { x: 2500, y: 4000 } as const;

interface Reach {
  segments: { ax: number; ay: number; dx: number; dy: number; inverseLengthSq: number }[];
  minX: number; minY: number; maxX: number; maxY: number;
  width: number;
  kind: 'stream' | 'swim' | 'deep';
}
interface Watershed {
  reaches: Reach[];
  lakeX: number; lakeY: number; lakeR: number; seaPhase?: number;
  islandX: number; islandY: number; islandR: number;
}

function segmentDistanceSq(x: number, y: number, segment: Reach['segments'][number]): number {
  const ox = x - segment.ax, oy = y - segment.ay;
  const t = Math.max(0, Math.min(1, (ox * segment.dx + oy * segment.dy) * segment.inverseLengthSq));
  return (ox - t * segment.dx) ** 2 + (oy - t * segment.dy) ** 2;
}

/** Each watershed shares exact tributary endpoints with its neighbors. */
export function createWorldWater(seed: number, settings: WorldWaterSettings = {}) {
  const cell = clamp(settings.regionSize, WORLD_STREAM.regionSize, ...WORLD_STREAM.regionSizeRange);
  const half = cell / 2;
  const riverWidth = clamp(settings.riverWidth, WORLD_STREAM.riverWidth, ...WORLD_STREAM.riverWidthRange);
  const waterCoverage = clamp(settings.waterCoverage, WORLD_STREAM.waterCoverage, ...WORLD_STREAM.waterCoverageRange);
  const cache = new Map<string, Watershed>();
  const startingCrossing = Math.min(7200, cell * .12);
  const hash = (x: number, y: number, salt: number): number => {
    const h = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x5f356495) ^ Math.imul(salt, 0x6c8e9cf5) ^ seed;
    return new Rng(h >>> 0).next();
  };
  const creekSpacing = cell / Math.ceil(cell / MAX_CREEK_SPACING);
  const eastPhase = hash(0, 0, 83) * Math.PI * 2;
  const northPhase = hash(0, 0, 97) * Math.PI * 2;
  const creekWidth = CREEK_HALF_WIDTH * riverWidth;
  const nextCreek = (position: number) =>
    Math.abs(position - (Math.floor(position / creekSpacing) + .5) * creekSpacing);

  function creekDistance(x: number, y: number): number {
    const east = x + 500 * Math.sin(y / 3700 + eastPhase)
      + 230 * Math.sin((y + x * .13) / 1430 + northPhase);
    const north = y + 545 * Math.sin(x / 4300 + northPhase)
      + 205 * Math.sin((x - y * .16) / 1780 + eastPhase);
    return Math.min(nextCreek(east), nextCreek(north));
  }

  const watershed = (ix: number, iy: number): Watershed => {
    const key = `${ix},${iy}`;
    const existing = cache.get(key);
    if (existing) return existing;
    const rng = new Rng((hash(ix, iy, 5) * 0xffffffff) >>> 0);
    const sea = waterCoverage > 0 && hash(ix, iy, 4) < Math.min(.12, waterCoverage / 40);
    const lakeR = sea ? rng.range(cell * .28, cell * .38)
      : waterCoverage > 0 && hash(ix, iy, 3) < Math.min(1, waterCoverage / 6)
        ? rng.range(2800, 5700) * Math.sqrt(waterCoverage) : 0;
    const centerSpread = half * (sea ? .12 : .38);
    const lakeX = half + rng.range(-centerSpread, centerSpread);
    const lakeY = half + rng.range(-centerSpread, centerSpread);
    const islandR = rng.chance(.36) ? rng.range(350, 850) : 0;
    const islandX = lakeX + rng.range(-1500, 1500), islandY = lakeY + rng.range(-1500, 1500);
    const phase = rng.range(0, Math.PI * 2);
    const hubX = lakeR ? lakeX : half + Math.sin(phase) * 3500;
    const hubY = lakeR ? lakeY : half + Math.cos(phase) * 3500;
    const endpoints = [
      { x: 0, y: half, roll: hash(ix, iy, 1) }, { x: cell, y: half, roll: hash(ix + 1, iy, 1) },
      { x: half, y: 0, roll: hash(ix, iy, 2) }, { x: half, y: cell, roll: hash(ix, iy + 1, 2) },
    ];
    const reaches: Reach[] = [];
    for (const [i, { x, y, roll }] of endpoints.entries()) {
      if (roll >= .48) continue;
      const kind = roll < .08 ? 'deep' : roll < .26 ? 'swim' : 'stream';
      const width = 82 * riverWidth * (kind === 'deep' ? 440 / 82 : kind === 'swim' ? 285 / 82 : 1);
      const bend = Math.sin(phase + i * 1.7) * 5600;
      const controlX = (x + hubX) * .5 + (i < 2 ? 0 : bend);
      const controlY = (y + hubY) * .5 + (i < 2 ? bend : 0);
      const segments: Reach['segments'] = [];
      let px = x, py = y;
      for (let step = 1; step <= 10; step++) {
        const t = step / 10, u = 1 - t;
        const qx = u * u * x + 2 * u * t * controlX + t * t * hubX;
        const qy = u * u * y + 2 * u * t * controlY + t * t * hubY;
        const dx = qx - px, dy = qy - py;
        segments.push({ ax: px, ay: py, dx, dy, inverseLengthSq: 1 / (dx * dx + dy * dy) });
        px = qx;
        py = qy;
      }
      const pad = width + MAX_BANK;
      reaches.push({ segments, kind, width,
        minX: Math.min(x, controlX, hubX) - pad, minY: Math.min(y, controlY, hubY) - pad,
        maxX: Math.max(x, controlX, hubX) + pad, maxY: Math.max(y, controlY, hubY) + pad });
    }
    // A broad, shallow river is guaranteed in the starting watershed. It runs
    // around the starting town pad and gives every seed a visible first river.
    if (ix === 0 && iy === 0) {
      const x = half * .30, y = half * 1.40, hubX = half * 1.65, hubY = half * .64;
      const controlX = half * 1.10, controlY = half * 1.85;
      const segments: Reach['segments'] = [];
      let px = x, py = y;
      for (let step = 1; step <= 16; step++) {
        const t = step / 16, u = 1 - t;
        const qx = u * u * x + 2 * u * t * controlX + t * t * hubX;
        const qy = u * u * y + 2 * u * t * controlY + t * t * hubY;
        const dx = qx - px, dy = qy - py;
        segments.push({ ax: px, ay: py, dx, dy, inverseLengthSq: 1 / (dx * dx + dy * dy) });
        px = qx;
        py = qy;
      }
      const width = 82 * riverWidth * 2.1;
      reaches.push({ segments, kind: 'swim', width,
        minX: Math.min(x, controlX, hubX) - width - MAX_BANK,
        minY: Math.min(y, controlY, hubY) - width - MAX_BANK,
        maxX: Math.max(x, controlX, hubX) + width + MAX_BANK,
        maxY: Math.max(y, controlY, hubY) + width + MAX_BANK });
    }
    if (ix === 0 && (iy === 0 || iy === -1)) {
      // Match the near-ranch bridge on both sides of the east road. The shared
      // endpoint keeps the river continuous across the watershed seam.
      const north = iy === -1;
      const y = north ? cell : 0;
      const points = [
        { x: startingCrossing, y },
        { x: startingCrossing + 94, y: y + (north ? -680 : 680) },
        { x: startingCrossing + (north ? 1300 : -950), y: y + (north ? -2600 : 3300) },
        { x: startingCrossing + (north ? 5200 : -1700), y: y + (north ? -6300 : 6800) },
      ];
      // In the southern cell this branch meets the guaranteed trunk.
      if (!north) points.push({ x: half * .30, y: half * 1.40 });
      const segments = points.slice(1).map(({ x, y }, index) => {
        const { x: ax, y: ay } = points[index];
        const dx = x - ax, dy = y - ay;
        return { ax, ay, dx, dy, inverseLengthSq: 1 / (dx * dx + dy * dy) };
      });
      const width = 208 * riverWidth;
      const pad = width + MAX_BANK;
      reaches.push({ segments, width, kind: 'swim',
        minX: Math.min(...points.map(point => point.x)) - pad, maxX: Math.max(...points.map(point => point.x)) + pad,
        minY: Math.min(...points.map(point => point.y)) - pad, maxY: Math.max(...points.map(point => point.y)) + pad });
    }
    const result = { reaches, lakeX, lakeY, lakeR, islandX, islandY, islandR, seaPhase: sea ? phase : undefined };
    cache.set(key, result);
    if (cache.size > 32) cache.delete(cache.keys().next().value!);
    return result;
  };

  const ranks = { stream: 1, swim: 2, deep: 3 } as const;
  function read(x: number, y: number, bank: boolean): number {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
    const worldX = x - REGION_ORIGIN.x, worldY = y - REGION_ORIGIN.y;
    const ix = Math.floor(worldX / cell), iy = Math.floor(worldY / cell);
    const px = worldX - ix * cell, py = worldY - iy * cell;
    const roadX = Math.min(px, cell - px), roadY = Math.min(py, cell - py);
    if (roadX ** 2 + roadY ** 2 < 1500 ** 2) return 0;
    const region = watershed(ix, iy);
    const lx = px - region.lakeX, ly = py - region.lakeY;
    let margin = region.lakeR ? Math.hypot(lx, ly) - region.lakeR : Infinity;
    if (region.seaPhase !== undefined && Math.abs(margin) < region.lakeR * .24) {
      const angle = Math.atan2(ly, lx) + region.seaPhase;
      margin -= region.lakeR * (.12 * Math.sin(angle * 3) + .064 * Math.cos(angle * 5) + .038 * Math.sin(angle * 9));
    }
    if (region.lakeR > 0 && region.islandR > 0) {
      const islandMargin = region.islandR - Math.hypot(px - region.islandX, py - region.islandY);
      margin = Math.max(margin, islandMargin);
    }
    let rank = margin < 0 ? 3 : 0;
    for (const reach of region.reaches) {
      if (px < reach.minX || px > reach.maxX || py < reach.minY || py > reach.maxY) continue;
      let distanceSq = Infinity;
      for (const segment of reach.segments) distanceSq = Math.min(distanceSq, segmentDistanceSq(px, py, segment));
      if (bank) margin = Math.min(margin, Math.sqrt(distanceSq) - reach.width);
      else if (distanceSq < reach.width * reach.width) rank = Math.max(rank, ranks[reach.kind]);
    }
    const creek = creekDistance(worldX, worldY) - creekWidth;
    if (bank) return 1 - Math.max(0, Math.min(1, margin / MAX_BANK, creek / CREEK_BANK_WIDTH));
    if (creek < 0) rank = Math.max(rank, ranks.stream);
    return rank && Math.min(roadX, roadY) <= WATER_BRIDGE_HALF_WIDTH ? 4 : rank;
  }
  const kinds = ['dry', 'stream', 'swim', 'deep', 'bridge'] as const;
  return {
    sample: (x: number, y: number): WorldWaterKind => kinds[read(x, y, false)],
    bankWeight: (x: number, y: number): number => read(x, y, true),
  };
}
