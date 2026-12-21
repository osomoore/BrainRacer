import { Rng } from '../../../src/core/rng';
import { WORLD_STREAM } from '../config';
import { buildCanyonlands, smoothStep as smooth } from './canyonlands';
import { hash, noise, type Biome, type ProceduralTerrain, type RegionKey,
  type TerrainChunk, type TerrainTown } from './proceduralTerrain';
import type { Segment, Vec2 } from './types';
import { createWorldWater, REGION_ORIGIN as ORIGIN, type WorldWaterKind } from './worldWater';

const SIZE = WORLD_STREAM.regionSize;
const CHUNK = WORLD_STREAM.chunkSize;
const SLOPE_LIMIT = .72;
const ROAD_HALF_WIDTH = 205;
const GATE_HALF_WIDTH = 410;
const CANYON_SCALE = 1.25;
const CANYON_TOWN = { x: 12400, y: 4000 };
const UNFINISHED: readonly Biome[] = ['desert', 'grasslands', 'rolling hills', 'woodlands',
  'pine forest', 'highlands', 'mountains', 'wetlands'];

interface Cell { col: number; row: number }
export interface WorldRegion extends Cell { key: RegionKey; biome: Biome; populated: boolean }
export interface ExpandedTerrain extends ProceduralTerrain {
  region(x: number, y: number): WorldRegion;
  townFor(key: RegionKey): TerrainTown;
  townAt(x: number, y: number): TerrainTown;
  trailTo(town: Vec2): readonly Vec2[];
  chunkAt(cx: number, cy: number): TerrainChunk;
  waterAt(x: number, y: number): WorldWaterKind;
  colorAt(x: number, y: number, slopeHint?: number, heightHint?: number): readonly [number, number, number];
  /** Sweeps the rider's footprint. Only riders can swim. */
  resolveMove(from: Vec2, to: Vec2, radius?: number, swim?: boolean): Vec2;
}

type Canyon = ReturnType<typeof buildCanyonlands>;
type Prop = ProceduralTerrain['scenery'][number];
const cacheValue = <T>(cache: Map<string, T>, key: string, limit: number, make: () => T): T => {
  const old = cache.get(key);
  if (old !== undefined) {
    cache.delete(key);
    cache.set(key, old);
    return old;
  }
  const value = make();
  cache.set(key, value);
  if (cache.size > limit) cache.delete(cache.keys().next().value!);
  return value;
};
const mod = (x: number, size: number) => ((x % size) + size) % size;
const pointAt = (a: Vec2, b: Vec2, t: number): Vec2 =>
  ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function isRegionKey(value: unknown): value is RegionKey {
  if (value === 'scrubland' || value === 'canyonlands') return true;
  if (typeof value !== 'string' || !/^region:-?[0-9]+:-?[0-9]+$/.test(value)) return false;
  return value.split(':').slice(1).every(part => Number.isSafeInteger(Number(part)) && Math.abs(Number(part)) <= 1e8);
}

export function createExpandedTerrain(seed: number, fencesEnabled: () => boolean): ExpandedTerrain {
  const hydrology = createWorldWater(seed);
  const chunks = new Map<string, TerrainChunk>();
  const canyons = new Map<string, Canyon>();
  const phase = hash(seed, 2, 3) * Math.PI * 2;
  const center = (col: number, row: number): Vec2 => ({ x: ORIGIN.x + col * SIZE, y: ORIGIN.y + row * SIZE });
  const keyFor = (col: number, row: number): RegionKey => {
    if (row === 0 && col === 0) return 'scrubland';
    if (row === 0 && col === 1) return 'canyonlands';
    return `region:${col}:${row}`;
  };
  // Even columns and every third row form an unbroken travel network. The pockets
  // between them reserve space for the remaining biomes while the world grows.
  const biomeFor = (col: number, row: number): Biome => {
    if (mod(col, 2) === 0) return 'scrubland';
    if (mod(row, 3) === 0 || hash(seed, col, row) < .42) return 'canyonlands';
    return UNFINISHED[Math.floor(hash(seed ^ 0x2f9da3, col, row) * UNFINISHED.length)];
  };
  const populated = (biome: Biome) => biome === 'scrubland' || biome === 'canyonlands';
  // Warp the edges in both axes. The amplitude is small relative to each cell,
  // so rounded shoulders and shallow bends leave every town well inside its region.
  const gridX = (x: number, y: number) => (x - ORIGIN.x + 3100 * Math.sin(y / 11300 + phase)
    + 1100 * Math.sin((x + y) / 5300 - phase)) / SIZE;
  const gridY = (x: number, y: number) => (y - ORIGIN.y + 3200 * Math.sin(x / 12700 - phase)
    + 1000 * Math.sin((y - x) / 6400 + phase)) / SIZE;
  const cellAt = (x: number, y: number): Cell =>
    ({ col: Math.floor(gridX(x, y) + .5), row: Math.floor(gridY(x, y) + .5) });
  const region = (x: number, y: number): WorldRegion => {
    const cell = cellAt(x, y);
    const biome = biomeFor(cell.col, cell.row);
    return { ...cell, key: keyFor(cell.col, cell.row), biome, populated: populated(biome) };
  };
  const makeTown = (col: number, row: number): TerrainTown => {
    const { x, y } = center(col, row);
    return { id: keyFor(col, row), x, y, spawns: [{ x: x - 500, y }, { x: x + 500, y }] };
  };
  const towns = [makeTown(0, 0), makeTown(1, 0)];
  const townFor = (key: RegionKey): TerrainTown => {
    if (key === 'scrubland') return towns[0];
    if (key === 'canyonlands') return towns[1];
    const [, col, row] = key.split(':');
    return makeTown(Number(col), Number(row));
  };
  const townAt = (x: number, y: number): TerrainTown => {
    const { col, row } = cellAt(x, y);
    return makeTown(col, row);
  };
  const roadDistance = (x: number, y: number) =>
    Math.min(Math.abs(x - ORIGIN.x - Math.round((x - ORIGIN.x) / SIZE) * SIZE),
      Math.abs(y - ORIGIN.y - Math.round((y - ORIGIN.y) / SIZE) * SIZE));
  const isGate = (x: number, y: number) => roadDistance(x, y) < GATE_HALF_WIDTH;
  const canyonAt = (col: number, row: number) => cacheValue(canyons, keyFor(col, row), 3, () => {
    const key = (hash(seed ^ 0xe48aa, col, row) * 0x100000000) >>> 0;
    return buildCanyonlands(key, CANYON_TOWN.y, CANYON_TOWN, 15000, 8000,
      (x, y, scale) => noise(key ^ 0x3912ac7, x, y, scale));
  });
  const toWorld = (town: Vec2, point: Vec2): Vec2 => ({
    x: town.x + (point.x - CANYON_TOWN.x) * CANYON_SCALE,
    y: town.y + (point.y - CANYON_TOWN.y) * CANYON_SCALE,
  });
  const sideTrails = canyonAt(1, 0).sideTrails.map(route => route.map(point => toWorld(towns[1], point)));
  const trail = [towns[0], ...canyonAt(1, 0).main.map(point => toWorld(towns[1], point)), towns[1]];

  const landscapeHeight = (x: number, y: number) => {
    const rolling = noise(seed, x, y, 6400) * 120 + noise(seed ^ 13, x, y, 1870) * 62
      + noise(seed ^ 37, x, y, 680) * 19;
    const ridge = 1 - Math.abs(noise(seed ^ 0x6d358, x + .42 * y, y - .28 * x, 12_000));
    return rolling + smooth(.70, .98, ridge) * smooth(.25, .80, noise(seed ^ 0x1285, x, y, 19_000)) * 1170;
  };

  const heightAt = (x: number, y: number): number => {
    // Use the unwarped lattice here. Far from the generated canyon and the pad,
    // adjacent tiles share exactly the same continuous height field.
    const col = Math.round((x - ORIGIN.x) / SIZE), row = Math.round((y - ORIGIN.y) / SIZE);
    const cx = ORIGIN.x + col * SIZE, cy = ORIGIN.y + row * SIZE;
    const dx = x - cx, dy = y - cy;
    let height = landscapeHeight(x, y);
    const localX = CANYON_TOWN.x + dx / CANYON_SCALE;
    const localY = CANYON_TOWN.y + dy / CANYON_SCALE;
    const inCanyon = localX > 6800 && localX < 15200 && localY > 0 && localY < 8000
      && biomeFor(col, row) === 'canyonlands';
    let canyonWeight = 0;
    if (inCanyon) {
      canyonWeight = smooth(6800, 7370, localX) * (1 - smooth(14600, 15200, localX))
        * smooth(0, 480, localY) * (1 - smooth(7520, 8000, localY));
      const canyon = canyonAt(col, row);
      height += (canyon.heightAt(localX, localY) * CANYON_SCALE - height) * canyonWeight;
    }
    if (!inCanyon) {
      const bank = hydrology.bankWeight(x, y);
      if (bank > 0) {
        const bed = noise(seed, x, y, 9800) * 85 - 36;
        height += (bed - height) * smooth(0, 1, bank);
      }
    }
    // The western highway feeds directly into the winding main canyon. The other
    // approaches use graded roads with generous shoulders through the mesas.
    const eastWest = Math.abs(dy) < Math.abs(dx);
    const road = roadDistance(x, y);
    if (road < 850) {
      const grade = eastWest ? landscapeHeight(x, cy) : landscapeHeight(cx, y);
      const level = grade * (1 - canyonWeight) - 135 * canyonWeight;
      const highway = eastWest && dx < -1050 ? 1 - canyonWeight : 1;
      height += (level - height) * (1 - smooth(ROAD_HALF_WIDTH, 850, road)) * highway;
    }
    const pad = Math.hypot(dx / 1250, dy / 1100);
    if (pad < 1.35) {
      const floor = biomeFor(col, row) === 'canyonlands' ? -135 : landscapeHeight(cx, cy);
      height += (floor - height) * (1 - smooth(.85, 1.35, pad));
    }
    return height;
  };

  const canyonRunoff = (x: number, y: number): boolean => {
    const col = Math.round((x - ORIGIN.x) / SIZE), row = Math.round((y - ORIGIN.y) / SIZE);
    const localX = (x - ORIGIN.x - col * SIZE) / CANYON_SCALE + CANYON_TOWN.x;
    const localY = (y - ORIGIN.y - row * SIZE) / CANYON_SCALE + CANYON_TOWN.y;
    if (localX < 8950 || localX > 11100 || localY < 1420 || localY > 2690 || biomeFor(col, row) !== 'canyonlands') return false;
    const route = canyonAt(col, row).sideTrails[0];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      if (a.x < 8880 || b.x > 11200 || a.y > 2700 || b.y > 2700) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((localX - a.x) * dx + (localY - a.y - 112) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(localX - a.x - dx * t, localY - a.y - dy * t - 112) < 48) return true;
    }
    return false;
  };
  const waterAt = (x: number, y: number): WorldWaterKind => {
    const water = hydrology.sample(x, y);
    return water === 'dry' && canyonRunoff(x, y) ? 'stream' : water;
  };
  const slopeAt = (x: number, y: number, r = 42) => {
    const h = heightAt(x, y);
    return Math.max(Math.abs(heightAt(x - r, y) - h), Math.abs(heightAt(x + r, y) - h),
      Math.abs(heightAt(x, y - r) - h), Math.abs(heightAt(x, y + r) - h)) / r;
  };
  const blendAt = (x: number, y: number): number => {
    const u = gridX(x, y), v = gridY(x, y), col = Math.round(u), row = Math.round(v);
    if (biomeFor(col, row) !== 'canyonlands') return 0;
    return smooth(0, .055, .5 - Math.max(Math.abs(u - col), Math.abs(v - row)));
  };
  const colorAt = (x: number, y: number, slopeHint?: number, heightHint?: number): [number, number, number] => {
    const canyon = blendAt(x, y);
    const grain = noise(seed ^ 49, x, y, 250);
    const green = smooth(-.4, .76, noise(seed ^ 82, x, y, 1900));
    const slope = slopeHint ?? slopeAt(x, y);
    const cliff = smooth(.45, SLOPE_LIMIT, slope);
    const road = (1 - smooth(120, 290, roadDistance(x, y) + grain * 18)) * (1 - cliff);
    const elevation = heightHint ?? heightAt(x, y);
    const stratum = Math.sin(elevation / 32) * .026 + grain * .035;
    const bedding = Math.sin(elevation / 62 + grain * .8) * .058 + grain * .028;
    const grass = [.57 - green * .17, .48 + green * .04, .31 - green * .03];
    const sandstone = [.76, .56, .40];
    const face = [.48 + bedding, .28 + bedding, .218 + bedding];
    const dirt = [.73, .56, .37];
    return grass.map((value, i) => {
      const earth = value + (sandstone[i] - value) * canyon + stratum;
      return earth * (1 - Math.max(cliff, road)) + face[i] * cliff + dirt[i] * road;
    }) as [number, number, number];
  };

  const habitatAt = (x: number, y: number) => {
    const { col, row } = cellAt(x, y);
    const town = center(col, row);
    const water = waterAt(x, y);
    return populated(biomeFor(col, row)) && Math.hypot(x - town.x, y - town.y) > 970
      && (water === 'dry' || water === 'bridge') && slopeAt(x, y) < .49;
  };

  const chunkAt = (cx: number, cy: number): TerrainChunk => cacheValue(chunks, `${cx},${cy}`, 112, () => {
    const left = cx * CHUNK, top = cy * CHUNK;
    const inChunk = ({ x, y }: Vec2) => x >= left && x < left + CHUNK && y >= top && y < top + CHUNK;
    const { col, row } = cellAt(left + CHUNK / 2, top + CHUNK / 2);
    const town = center(col, row);
    const biome = biomeFor(col, row);
    const rng = new Rng((hash(seed ^ 771, cx, cy) * 0x100000000) >>> 0);
    const result: TerrainChunk = { rocks: [], cacti: [], scenery: [], water: [], cliffs: [], populatedFences: [] };
    const scenery: Prop[] = [];
    const props: TerrainChunk = { ...result, scenery };
    const desertTints = [0xbd653e, 0xa74f31, 0xc28351];
    const scrubTints = [0x477341, 0x648049, 0x917b50];
    const open = (x: number, y: number) => Math.hypot(x - town.x, y - town.y) > 1450
      && roadDistance(x, y) > 300 && habitatAt(x, y);
    if (populated(biome)) {
      // The empty margin around each chunk keeps large collision circles spaced
      // across chunk borders as well as within them.
      for (let i = 0; i < 16; i++) {
        const x = left + rng.range(175, CHUNK - 175), y = top + rng.range(175, CHUNK - 175);
        if (!open(x, y)) continue;
        const point = { x, y };
        const solids = [...result.rocks, ...result.cacti];
        const clear = solids.every(other => Math.hypot(other.x - x, other.y - y) > other.radius + 260);
        if (i < 6 && clear) {
          if (i < 4 || biome === 'canyonlands') result.rocks.push({ ...point, radius: rng.range(37, 83) });
          else result.cacti.push({ ...point, radius: rng.range(32, 52) });
        } else {
          const kind = biome === 'scrubland' ? rng.pick(['grass', 'scrub', 'tree'] as const)
            : rng.pick(['grass', 'scrub'] as const);
          scenery.push({ ...point, kind, scale: rng.range(.68, 1.38), angle: rng.range(0, Math.PI * 2),
            tint: rng.pick(biome === 'canyonlands' ? desertTints : scrubTints) });
        }
      }
      if (biome === 'canyonlands' && Math.abs(left + CHUNK / 2 - town.x) < 8500
        && Math.abs(top + CHUNK / 2 - town.y) < 6000) {
        const canyon = canyonAt(col, row);
        const landmarks = new Rng((hash(seed ^ 221, col, row) * 0x100000000) >>> 0);
        canyon.archSites.forEach((site, i) => {
          const route = i === 1 ? canyon.main : canyon.sideTrails[i === 0 ? 0 : 1];
          const index = route.findIndex(point => point.x === site.x && point.y === site.y);
          const angle = Math.atan2(route[index + 1].x - route[index - 1].x, route[index + 1].y - route[index - 1].y);
          const point = toWorld(town, site);
          if (inChunk(point)) scenery.push({ ...point, kind: 'arch', scale: 2.4, angle, tint: 0xc77e59 });
        });
        canyon.basins.forEach((basin, index) => {
          for (let i = 0; i < 4; i++) {
            const angle = landmarks.range(0, Math.PI * 2);
            const offset = basin.width * landmarks.range(.64, .93);
            const point = toWorld(town, { x: basin.x + Math.cos(angle) * offset, y: basin.y + Math.sin(angle) * offset });
            const kind = (['hoodoo', 'balanced', 'spire'] as const)[(i + index) % 3];
            const scale = landmarks.range(1.35, 2);
            if (!inChunk(point) || !open(point.x, point.y)
              || scenery.some(other => Math.hypot(other.x - point.x, other.y - point.y) < 270)
              || [...result.rocks, ...result.cacti].some(other => Math.hypot(other.x - point.x, other.y - point.y) < other.radius + 255)) continue;
            scenery.push({ ...point, kind, scale, angle, tint: desertTints[index % desertTints.length] });
          }
        });
      }
    }
    // March only chunks near a warped boundary. The same region rule is used by
    // movement and the rendered fence, independent of chunk load order.
    const corners = [[left, top], [left + CHUNK, top], [left, top + CHUNK], [left + CHUNK, top + CHUNK]];
    if (corners.some(([x, y]) => keyFor(cellAt(x, y).col, cellAt(x, y).row) !== keyFor(col, row))) {
      const step = CHUNK / 10;
      const vertex = (i: number, j: number) => {
        const p = { x: left + i * step, y: top + j * step };
        return { p, r: region(p.x, p.y) };
      };
      const grid = Array.from({ length: 11 }, (_, j) => Array.from({ length: 11 }, (_, i) => vertex(i, j)));
      for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) {
        const box = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
        const compulsory: Vec2[] = [], optional: Vec2[] = [];
        for (let side = 0; side < 4; side++) {
          const a = box[side], b = box[(side + 1) % 4];
          if (a.r.key === b.r.key || (!a.r.populated && !b.r.populated)) continue;
          let lo = 0, hi = 1;
          for (let n = 0; n < 7; n++) {
            const t = (lo + hi) / 2, p = pointAt(a.p, b.p, t);
            const cell = cellAt(p.x, p.y);
            if (cell.col === a.r.col && cell.row === a.r.row) lo = t;
            else hi = t;
          }
          (a.r.populated !== b.r.populated ? compulsory : optional).push(pointAt(a.p, b.p, (lo + hi) / 2));
        }
        const append = (points: Vec2[], segments: Segment[], gated: boolean) => {
          for (let i = 1; i < points.length; i += 2) {
            const a = points[i - 1], b = points[i], mid = pointAt(a, b, .5);
            if (!gated || !isGate(mid.x, mid.y)) segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y });
          }
        };
        append(compulsory, result.cliffs, false);
        append(optional, result.populatedFences!, true);
      }
    }
    return props;
  });

  const openStep = (from: Vec2, to: Vec2, radius: number, swim: boolean): boolean => {
    const water = waterAt(to.x, to.y);
    if (water === 'deep' || (!swim && water === 'swim')) return false;
    const gx = gridX(to.x, to.y), gy = gridY(to.x, to.y);
    const col = Math.round(gx), row = Math.round(gy);
    if (!populated(biomeFor(col, row))) return false;
    if (.5 - Math.max(Math.abs(gx - col), Math.abs(gy - row)) < radius * 1.4 / SIZE) {
      const start = cellAt(from.x, from.y);
      for (const [dx, dy] of [[radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
        const edge = cellAt(to.x + dx, to.y + dy);
        if (!populated(biomeFor(edge.col, edge.row))
          || (fencesEnabled() && (edge.col !== start.col || edge.row !== start.row) && !isGate(to.x, to.y))) return false;
      }
    }
    const grade = slopeAt(to.x, to.y, radius);
    return grade <= SLOPE_LIMIT || grade <= slopeAt(from.x, from.y, radius) + .002;
  };
  const resolveMove = (from: Vec2, to: Vec2, radius = 42, swim = false): Vec2 => {
    const advance = (a: Vec2, b: Vec2): Vec2 => {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 22);
      let previous = a;
      for (let i = 1; i <= steps; i++) {
        const next = i === steps ? b : pointAt(a, b, i / steps);
        if (!openStep(previous, next, radius, swim)) return previous;
        previous = next;
      }
      return previous;
    };
    if (from.x === to.x && from.y === to.y) return to;
    const straight = advance(from, to);
    if (straight === to) return to;
    const x = advance(straight, { x: to.x, y: straight.y });
    const y = advance(straight, { x: straight.x, y: to.y });
    return Math.abs(x.x - straight.x) >= Math.abs(y.y - straight.y) ? x : y;
  };

  return {
    width: Infinity, height: Infinity, towns, trail, sideTrails,
    rocks: [], cacti: [], scenery: [], water: [], cliffs: [],
    region, townAt, townFor, chunkAt, habitatAt, heightAt, blendAt, colorAt, waterAt,
    trailTo(town) {
      const { col, row } = cellAt(town.x, town.y);
      if (biomeFor(col, row) !== 'canyonlands') return [];
      return [...canyonAt(col, row).main.map(point => toWorld(town, point)), town];
    },
    regionAt: (x, y) => biomeFor(cellAt(x, y).col, cellAt(x, y).row) === 'canyonlands' ? 'canyonlands' : 'scrubland',
    resolveMove,
    traversable(from, to) {
      const distance = Math.hypot(to.x - from.x, to.y - from.y);
      if (!distance) return true;
      const steps = Math.ceil(distance / 40);
      let last = from;
      for (let i = 1; i <= steps; i++) {
        const point = pointAt(from, to, i / steps);
        if (!openStep(last, point, 30, false)) return false;
        last = point;
      }
      return true;
    },
  };
}
