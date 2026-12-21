/** Seeded, Phaser-free two-region terrain for Number Ranch. */
import { Rng } from '../../../src/core/rng';
import { buildCanyonlands, smoothStep as smooth } from './canyonlands';
import { TOWN_LAYOUT } from './townLayout';
import { HORSE, PASTURE_VIEW } from '../config';
import type { Circle, Segment, Vec2 } from './types';

export type RegionId = 'scrubland' | 'canyonlands';
export type RegionKey = RegionId | `region:${number}:${number}`;
export type Biome = RegionId | 'desert' | 'grasslands' | 'rolling hills' | 'woodlands'
  | 'pine forest' | 'highlands' | 'mountains' | 'wetlands';

export interface TerrainTown extends Vec2 {
  id: RegionKey;
  spawns: readonly Vec2[];
}

export interface ProceduralTerrain {
  width: number;
  height: number;
  towns: readonly TerrainTown[];
  /** Main west-to-east route between towns. */
  trail: readonly Vec2[];
  /** Optional scenic routes branching off the main route. */
  sideTrails: readonly (readonly Vec2[])[];
  rocks: Circle[];
  cacti: Circle[];
  cliffs: Segment[];
  /** Canyon habitat lives in the connected channels and on the upper saddle. */
  habitatAt(x: number, y: number): boolean;
  heightAt(x: number, y: number): number;
  regionAt(x: number, y: number): RegionId;
  blendAt(x: number, y: number): number;
  colorAt(x: number, y: number): readonly [number, number, number];
  traversable(from: Vec2, to: Vec2): boolean;
  /** Moves a rider footprint along the requested direction, stopping cleanly at steep edges. */
  resolveMove(from: Vec2, to: Vec2, radius?: number): Vec2;
  water: readonly { x: number; y: number; radius: number }[];
  scenery: readonly {
    x: number;
    y: number;
    kind: 'scrub' | 'grass' | 'tree' | 'spire' | 'hoodoo' | 'balanced' | 'arch';
    scale: number;
    angle: number;
    tint: number;
  }[];
}

export interface TerrainChunk extends Pick<ProceduralTerrain, 'rocks' | 'cacti' | 'scenery' | 'water' | 'cliffs'> {
  populatedFences?: Segment[];
}

export function landmarkRadius(kind: ProceduralTerrain['scenery'][number]['kind'], scale: number): number {
  const radius = kind === 'spire' ? .56 : kind === 'hoodoo' ? .63 : kind === 'balanced' ? .60 : 0;
  return radius * scale * PASTURE_VIEW.units;
}

/** Keep the opening of a natural arch clear while blocking its supports. */
export function landmarkFootprints({ x, y, kind, scale, angle }: ProceduralTerrain['scenery'][number]): Circle[] {
  if (kind === 'arch') {
    return [-1, 1].map(side => {
      const offset = side * scale * PASTURE_VIEW.units * 1.3;
      return { x: x + Math.cos(angle) * offset, y: y - Math.sin(angle) * offset, radius: scale * PASTURE_VIEW.units * .34 };
    });
  }
  const radius = landmarkRadius(kind, scale);
  return radius ? [{ x, y, radius }] : [];
}

const W = 15000;
const H = 8000;
const TAU = Math.PI * 2;
const SLOPE_LIMIT = .72;
// Keep a full largest-horse diameter plus room to steer between adjacent solid props.
const PROP_PASSAGE_CLEARANCE = HORSE.maxRadius * 2 + 48;

const clamp = (n: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, n));

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

export function hash(seed: number, x: number, y: number): number {
  let n = (seed ^ Math.imul(x, 0x45d9f3b) ^ Math.imul(y, 0x119de1f3)) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise(seed: number, x: number, y: number, scale: number): number {
  const gridX = x / scale;
  const gridY = y / scale;
  const cellX = Math.floor(gridX);
  const cellY = Math.floor(gridY);
  const fractionX = gridX - cellX;
  const fractionY = gridY - cellY;
  const blendX = fractionX * fractionX * (3 - 2 * fractionX);
  const blendY = fractionY * fractionY * (3 - 2 * fractionY);
  const topLeft = hash(seed, cellX, cellY) * 2 - 1;
  const topRight = hash(seed, cellX + 1, cellY) * 2 - 1;
  const bottomLeft = hash(seed, cellX, cellY + 1) * 2 - 1;
  const bottomRight = hash(seed, cellX + 1, cellY + 1) * 2 - 1;
  const top = topLeft + (topRight - topLeft) * blendX;
  const bottom = bottomLeft + (bottomRight - bottomLeft) * blendX;
  return top * (1 - blendY) + bottom * blendY;
}

function segmentDistanceSq(x: number, y: number, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  const offsetX = x - a.x - t * dx;
  const offsetY = y - a.y - t * dy;
  return offsetX * offsetX + offsetY * offsetY;
}

export function generateTerrain(seed: number): ProceduralTerrain {
  const rng = new Rng(seed);
  const noiseSeed = seed | 0;
  const westY = rng.range(3700, 4300);
  const eastY = rng.range(3700, 4300);
  const westX = rng.range(2200, 2700);
  const eastX = rng.range(12300, 12800);
  const towns: readonly TerrainTown[] = [
    {
      id: 'scrubland',
      x: westX,
      y: westY,
      spawns: [{ x: westX - 500, y: westY }, { x: westX + 500, y: westY }],
    },
    {
      id: 'canyonlands',
      x: eastX,
      y: eastY,
      spawns: [{ x: eastX - 500, y: eastY }, { x: eastX + 500, y: eastY }],
    },
  ];

  const entranceY = clamp((westY + eastY) / 2, 3800, 4200);
  const canyon = buildCanyonlands(seed, entranceY, towns[1], W, H,
    (x, y, scale) => noise(noiseSeed ^ 0x3912ac7, x, y, scale));
  const westTrail = [
    { x: towns[0].x + 850, y: westY },
    { x: 4200, y: westY },
    { x: 6100, y: entranceY },
    { x: canyon.main[0].x, y: canyon.main[0].y },
  ];
  const trail = [...westTrail, ...canyon.main.slice(1).map(({ x, y }) => ({ x, y }))];
  const segments = (route: readonly Vec2[]) => route.slice(1).map((end, i) => ({ start: route[i], end }));
  const trailSegments = segments(trail);
  const scenicSegments = canyon.sideTrails.flatMap(segments);
  const landmarks = new Rng(seed).fork(31);
  const arches = canyon.archSites.map((site, i): ProceduralTerrain['scenery'][number] => {
    const route = i === 0 ? canyon.sideTrails[0] : i === 1 ? canyon.main : canyon.sideTrails[1];
    const center = route.findIndex(point => distance(site, point) < 1);
    const a = route[center - 1], b = route[center + 1];
    return { x: site.x, y: site.y, kind: 'arch', scale: landmarks.range(2.05, 2.42),
      angle: Math.atan2(b.x - a.x, b.y - a.y), tint: i === 1 ? 0xb86648 : 0xcf8964 };
  });

  const water: { x: number; y: number; radius: number }[] = [];
  water.push({ x: 5200, y: 2200, radius: 155 });
  for (let i = 0; i < 9; i++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const pond = {
        x: i < 3 ? rng.range(800, 5600) : rng.range(4500, 7300),
        y: rng.range(900, H - 900),
        radius: rng.range(95, 175),
      };
      const clearOfTowns = towns.every(town =>
        Math.hypot((pond.x - town.x) / 1450, (pond.y - town.y) / 1200) > 1,
      );
      const clearOfTrail = trailSegments.every(({ start, end }) =>
        segmentDistanceSq(pond.x, pond.y, start, end) > (pond.radius + 520) ** 2,
      );
      const clearOfWater = water.every(other => distance(pond, other) > (pond.radius + other.radius) * 2.35);
      if (clearOfTowns && clearOfTrail && clearOfWater) {
        water.push(pond);
        break;
      }
    }
  }
  function closeToRoutes(point: Vec2, clearance: number): boolean {
    const limit = clearance * clearance;
    return trailSegments.some(({ start, end }) => segmentDistanceSq(point.x, point.y, start, end) < limit)
      || scenicSegments.some(({ start, end }) => segmentDistanceSq(point.x, point.y, start, end) < limit);
  }

  // An oasis sits off the riding line of a large basin, with room to circle it.
  for (const basin of canyon.basins.slice(0, 4)) {
    if (water.filter(p => p.x > 7500).length >= 2) break;
    const bearing = landmarks.range(0, TAU);
    for (let i = 0; i < 8; i++) {
      const angle = bearing + i * TAU / 8;
      const radius = landmarks.range(123, 167);
      const offset = basin.width - 155;
      const point = { x: basin.x + Math.cos(angle) * offset, y: basin.y + Math.sin(angle) * offset, radius };
      if (closeToRoutes(point, radius + HORSE.maxRadius + 58)) continue;
      water.push(point);
      break;
    }
  }

  const grade = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
    Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
  const rawHeight = (x: number, y: number): number => {
    if (x >= 7800) return canyon.heightAt(x, y);
    const western = 65 * noise(noiseSeed, x, y, 2100) + 30 * noise(noiseSeed ^ 0x15a4e35, x, y, 850)
      + 12 * noise(noiseSeed ^ 0x5bd1e99, x, y, 310)
      + 135 * grade(x, y, 5200, 1500, 1400, 850) - 82 * grade(x, y, 6250, 5480, 1500, 1050);
    if (x <= 7000) return western;
    const blend = smooth(7000, 7800, x);
    return western + (canyon.heightAt(x, y) - western) * blend;
  };

  const pondBeds = water.map(pond => ({ pond, floor: rawHeight(pond.x, pond.y) - 28 }));
  const grades = segments(westTrail).map(({ start, end }) => ({
    start,
    dx: end.x - start.x,
    dy: end.y - start.y,
    lengthSq: (end.x - start.x) ** 2 + (end.y - start.y) ** 2,
    startHeight: rawHeight(start.x, start.y),
    endHeight: rawHeight(end.x, end.y),
  }));
  const townPads = towns.map(town => ({ town, height: rawHeight(town.x, town.y) }));
  const heightAt = (x: number, y: number): number => {
    const worldX = clamp(x, 0, W);
    const worldY = clamp(y, 0, H);
    let height = rawHeight(worldX, worldY);
    let trailHeight = 0;
    let totalWeight = 0;
    let trailBlend = 0;

    for (const { start, dx, dy, lengthSq, startHeight, endHeight } of grades) {
      const t = clamp(((worldX - start.x) * dx + (worldY - start.y) * dy) / lengthSq, 0, 1);
      const offsetX = worldX - start.x - t * dx;
      const offsetY = worldY - start.y - t * dy;
      const distanceSq = offsetX * offsetX + offsetY * offsetY;
      if (distanceSq >= 520 * 520) continue;
      const influence = (1 - smooth(190, 520, Math.sqrt(distanceSq))) * (1 - smooth(6900, 7380, worldX));
      const weight = influence * influence;
      trailHeight += (startHeight * (1 - t) + endHeight * t) * weight;
      totalWeight += weight;
      trailBlend = Math.max(trailBlend, influence);
    }
    // Blending overlapping grades keeps the forks and bends smooth across the width of the trail.
    if (totalWeight > 0) height = height * (1 - trailBlend) + trailHeight / totalWeight * trailBlend;

    for (const pad of townPads) {
      const dx = (worldX - pad.town.x) / 1250;
      const dy = (worldY - pad.town.y) / 1100;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < 1.5625) {
        const townBlend = 1 - smooth(.85, 1.25, Math.sqrt(distanceSq));
        height = height * (1 - townBlend) + pad.height * townBlend;
      }
    }

    for (const { pond, floor } of pondBeds) {
      const dx = worldX - pond.x;
      const dy = worldY - pond.y;
      const basinRadius = pond.radius;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < basinRadius * basinRadius) {
        const bank = smooth(basinRadius * .35, basinRadius, Math.sqrt(distanceSq));
        height = floor * (1 - bank) + height * bank;
      }
    }
    return height;
  };

  const regionAt = (x: number, _y: number): RegionId =>
    x < 7500 ? 'scrubland' : 'canyonlands';
  const blendAt = (x: number, _y: number): number => smooth(6500, 8500, x);

  const colorAt = (x: number, y: number): readonly [number, number, number] => {
    const blend = blendAt(x, y);
    const variation = noise(noiseSeed, x, y, 720) * .075;
    const height = heightAt(x, y);
    const greenPatch = .18 + .72 * smooth(-.22, .74, noise(noiseSeed ^ 0x335a2b1, x, y, 980)
      + noise(noiseSeed ^ 0x785afa1, x, y, 420) * .22);
    const rockFace = blend > 0 ? smooth(.38, SLOPE_LIMIT * 1.13, localSlope(x, y)) * blend : 0;
    const grain = .49 + .30 * noise(noiseSeed ^ 0x891ab2, x, y, 270);
    const tan = [.65 + variation, .55 + variation, .37 + variation];
    const meadow = [.39 + variation, .53 + variation, .31 + variation];
    const rim = smooth(475, 960, height);
    const red = [
      .76 + variation - rim * .09,
      .57 + variation - rim * .12,
      .40 + variation - rim * .09,
    ];
    const cliff = [.52 + grain * .08, .30 + grain * .05, .265 + grain * .04];
    const scrub = tan.map((channel, index) => channel * (1 - greenPatch) + meadow[index] * greenPatch);
    const base = scrub.map((channel, index) => channel * (1 - blend) + red[index] * blend);
    let trailDistanceSq = Infinity;
    for (const { start, end } of trailSegments) {
      trailDistanceSq = Math.min(trailDistanceSq, segmentDistanceSq(x, y, start, end));
    }
    const roughEdge = 25 * noise(noiseSeed ^ 0x4327ac, x, y, 160);
    let dirtBlend = 1 - smooth(92, 205, Math.sqrt(trailDistanceSq) + roughEdge);
    const street = TOWN_LAYOUT.street;
    for (const town of towns) {
      const streetDistance = Math.hypot(Math.max(0, Math.abs(x - town.x) - street.width / 2 + 65),
        Math.max(0, Math.abs(y - town.y - street.y) - street.length / 2 + 55));
      dirtBlend = Math.max(dirtBlend, 1 - smooth(10, 145, streetDistance + roughEdge));
    }
    const dirt = [.71 + variation * .4, .55 + variation * .5, .35 + variation * .4];
    const bank = water.some(pond => Math.hypot(x - pond.x, y - pond.y) < pond.radius * 1.27) ? .12 : 0;
    const bankTint = [.48, .52, .32];
    return base.map((channel, index) => {
      const shore = channel * (1 - bank) + bankTint[index] * bank;
      const rideable = shore * (1 - dirtBlend) + dirt[index] * dirtBlend;
      return rideable * (1 - rockFace) + cliff[index] * rockFace;
    }) as [number, number, number];
  };

  const closeToTrail = (point: Vec2, clearance: number): boolean => {
    return trailSegments.some(({ start, end }) =>
      segmentDistanceSq(point.x, point.y, start, end) < clearance * clearance);
  };
  const isReserved = (point: Vec2, radius: number): boolean => {
    for (const town of towns) {
      const dx = (point.x - town.x) / 1300;
      const dy = (point.y - town.y) / 1050;
      if (dx * dx + dy * dy < 1) return true;
      for (const spawn of town.spawns) {
        if (distance(point, spawn) < radius + 460) return true;
      }
    }
    return (point.x < 7800 ? closeToTrail(point, radius + 240) : closeToRoutes(point, radius + 210))
      || arches.some(arch => distance(arch, point) < arch.scale * 132 + radius * .33)
      || water.some(pond => distance(point, pond) < pond.radius + radius * .4);
  };

  function localSlope(x: number, y: number): number {
    return Math.hypot(heightAt(x + 36, y) - heightAt(x - 36, y),
      heightAt(x, y + 36) - heightAt(x, y - 36)) / 72;
  }

  const levelEnoughForProps = ({ x, y }: Vec2) => localSlope(x, y) < .49;
  const scenery: ProceduralTerrain['scenery'][number][] = [...arches];
  const canyonColors = [0xa8462b, 0xc05a32, 0xd07a42, 0x8f3828];
  const standingRocks: Circle[] = [];
  for (const [index, basin] of canyon.basins.entries()) {
    const kind = (['hoodoo', 'balanced', 'spire'] as const)[index % 3];
    for (let i = 0; i < 40; i++) {
      const angle = landmarks.range(0, TAU);
      const offset = landmarks.range(245, basin.width + 40);
      const point = { x: basin.x + Math.cos(angle) * offset, y: basin.y + Math.sin(angle) * offset };
      const scale = landmarks.range(1.25, 2.05);
      const radius = landmarkRadius(kind, scale);
      if (closeToRoutes(point, radius + 120) || !levelEnoughForProps(point)
        || towns.some(town => distance(town, point) < 1520)
        || water.some(pond => distance(pond, point) < pond.radius + radius + 40)
        || arches.some(arch => distance(arch, point) < arch.scale * 155 + radius)
        || standingRocks.some(rock => distance(rock, point) < rock.radius + radius + PROP_PASSAGE_CLEARANCE)) continue;
      standingRocks.push({ ...point, radius });
      scenery.push({ ...point, kind, scale, angle, tint: landmarks.pick(canyonColors) });
    }
  }

  const rocks: Circle[] = [];
  const cacti: Circle[] = [];
  const cliffs: Segment[] = [];
  function clearOfSolids(point: Vec2, radius: number): boolean {
    return standingRocks.every(rock => distance(point, rock) >= rock.radius + radius + PROP_PASSAGE_CLEARANCE)
      && rocks.every(rock => distance(point, rock) >= rock.radius + radius + PROP_PASSAGE_CLEARANCE)
      && cacti.every(cactus => distance(point, cactus) >= cactus.radius + radius + PROP_PASSAGE_CLEARANCE);
  }

  // Concentrate boulders in the shoulders of the basin and in the back of the box canyon.
  for (const basin of [canyon.basins[1], canyon.basins[2], canyon.basins[4]]) {
    for (let i = 0; i < 88; i++) {
      const bearing = landmarks.range(0, TAU);
      const offset = landmarks.range(270, basin.width + 50);
      const point = { x: basin.x + Math.cos(bearing) * offset, y: basin.y + Math.sin(bearing) * offset };
      const radius = landmarks.range(50, 109);
      if (!isReserved(point, radius) && levelEnoughForProps(point) && clearOfSolids(point, radius)) {
        rocks.push({ ...point, radius });
      }
    }
  }
  for (let index = 0; index < 480; index++) {
    const point = { x: rng.range(220, W - 220), y: rng.range(220, H - 220) };
    const rockRadius = rng.range(34, 100);
    const clearanceRadius = Math.max(rockRadius, 62);
    if (isReserved(point, rockRadius)) continue;
    if (!clearOfSolids(point, clearanceRadius)) continue;
    const isRock = rng.chance(.54 + .25 * (1 - blendAt(point.x, point.y)));
    const radius = isRock ? rockRadius : rng.range(30, 62);
    if (isRock) rocks.push({ ...point, radius });
    else cacti.push({ ...point, radius });
  }

  // The playable acreage has a continuous fence on every side. Its segments are also
  // the authoritative collision boundary consumed by Ranch's solid-edge handling.
  cliffs.push(
    { ax: 80, ay: 80, bx: W - 80, by: 80 },
    { ax: W - 80, ay: 80, bx: W - 80, by: H - 80 },
    { ax: W - 80, ay: H - 80, bx: 80, by: H - 80 },
    { ax: 80, ay: H - 80, bx: 80, by: 80 },
  );

  const scrubColors = [0x356b35, 0x568743, 0x9a824d, 0x7b6a3f];
  for (const pond of water.filter(p => p.x > 7500)) {
    for (let i = 0; i < 9; i++) {
      const angle = landmarks.range(0, TAU);
      const offset = pond.radius * landmarks.range(1.14, 1.42);
      const point = { x: pond.x + Math.cos(angle) * offset, y: pond.y + Math.sin(angle) * offset };
      if (closeToRoutes(point, HORSE.maxRadius + 75) || !levelEnoughForProps(point)) continue;
      scenery.push({ ...point, kind: i < 2 ? 'tree' : 'grass', scale: landmarks.range(.8, 1.3),
        angle, tint: landmarks.pick(scrubColors) });
    }
  }
  for (let cluster = 0; cluster < 82; cluster++) {
    const centerX = rng.range(350, W - 350);
    const centerY = rng.range(350, H - 350);
    const count = rng.int(4, 9);
    for (let index = 0; index < count; index++) {
      const x = clamp(centerX + rng.range(-260, 260), 80, W - 80);
      const y = clamp(centerY + rng.range(-220, 220), 80, H - 80);
      const point = { x, y };
      if (isReserved(point, 125) || !levelEnoughForProps(point)) continue;
      const inCanyon = blendAt(x, y) > .58;
      const kind = inCanyon ? rng.pick(['scrub', 'grass'] as const)
        : rng.weighted(['scrub', 'grass', 'tree'] as const, [5, 3, 2]);
      scenery.push({ x, y, kind, scale: rng.range(.7, 1.45), angle: rng.range(0, TAU),
        tint: rng.pick(inCanyon ? canyonColors : scrubColors) });
    }
  }
  for (const props of [rocks, cacti]) {
    for (let index = props.length - 1; index >= 0; index--) {
      if (!levelEnoughForProps(props[index])) props.splice(index, 1);
    }
  }

  const footprintDirections = Array.from({ length: 8 }, (_, index) => ({
    x: Math.cos(index * Math.PI / 4), y: Math.sin(index * Math.PI / 4),
  }));
  const traversable = (from: Vec2, to: Vec2): boolean => {
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / 45));
    const outsideWorld = (point: Vec2): boolean =>
      point.x < 80 || point.y < 80 || point.x > W - 80 || point.y > H - 80;
    if (outsideWorld(from) || outsideWorld(to)) return false;
    for (let index = 0; index < steps; index++) {
      const startT = index / steps;
      const endT = (index + 1) / steps;
      const startX = from.x + (to.x - from.x) * startT;
      const startY = from.y + (to.y - from.y) * startT;
      const endX = from.x + (to.x - from.x) * endT;
      const endY = from.y + (to.y - from.y) * endT;
      const slope = Math.abs(heightAt(startX, startY) - heightAt(endX, endY))
        / Math.max(1, Math.hypot(endX - startX, endY - startY));
      if (slope > SLOPE_LIMIT) return false;
    }
    return true;
  };

  const resolveMove = (from: Vec2, to: Vec2, radius = 55): Vec2 => {
    if (from.x === to.x && from.y === to.y) return to;
    const fence = 80 + radius;
    const bound = (point: Vec2): Vec2 => ({
      x: Math.max(fence, Math.min(W - fence, point.x)),
      y: Math.max(fence, Math.min(H - fence, point.y)),
    });
    const origin = bound(from);
    const target = bound(to);
    const reach = Math.max(12, radius);
    // Cross-grade matters even during sideways travel. Sample the footprint around its
    // center so a shallow approach cannot put the rider in the middle of a steep face.
    const gradeAt = (point: Vec2): number => {
      const height = heightAt(point.x, point.y);
      let largest = 0;
      for (const direction of footprintDirections) {
        const sample = heightAt(point.x + direction.x * reach, point.y + direction.y * reach);
        largest = Math.max(largest, Math.abs(sample - height) / reach);
      }
      return largest;
    };
    const advance = (a: Vec2, b: Vec2): Vec2 => {
      const length = distance(a, b);
      if (length < 1e-6) return a;
      const steps = Math.ceil(length / Math.max(12, reach / 2));
      const pointAt = (t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      let previous = a;
      let grade = gradeAt(a);
      for (let index = 1; index <= steps; index++) {
        const t = index / steps;
        const next = index === steps ? b : pointAt(t);
        const nextGrade = gradeAt(next);
        // A correction may start on the face. Allow a small change in steepness
        // to get past a local dip in the grade and find safe ground again.
        const limit = grade > SLOPE_LIMIT ? grade + .02 : SLOPE_LIMIT;
        if (nextGrade <= limit) {
          previous = next;
          grade = nextGrade;
          continue;
        }
        let low = (index - 1) / steps;
        let high = t;
        for (let iteration = 0; iteration < 7; iteration++) {
          const mid = (low + high) / 2;
          if (gradeAt(pointAt(mid)) <= limit) low = mid;
          else high = mid;
        }
        return low > (index - 1) / steps ? pointAt(low) : previous;
      }
      return b;
    };
    const straight = advance(origin, target);
    if (straight === target) return target;
    const across = advance(straight, { x: target.x, y: straight.y });
    const along = advance(straight, { x: straight.x, y: target.y });
    return distance(straight, across) >= distance(straight, along) ? across : along;
  };

  return {
    width: W,
    height: H,
    towns,
    trail,
    sideTrails: canyon.sideTrails.map(route => route.map(({ x, y }) => ({ x, y }))),
    habitatAt: (x, y) => x < 7800 || heightAt(x, y) < 530,
    rocks,
    cacti,
    cliffs,
    heightAt,
    regionAt,
    blendAt,
    colorAt,
    traversable,
    resolveMove,
    water,
    scenery,
  };
}
