/** Seeded, Phaser-free two-region terrain for Number Ranch. */
import { Rng } from '../../../src/core/rng';
import { TOWN_LAYOUT } from './townLayout';
import { HORSE, PASTURE_VIEW } from '../config';
import type { Circle, Segment, Vec2 } from './types';

export type RegionId = 'scrubland' | 'canyonlands';

export interface TerrainTown extends Vec2 {
  id: RegionId;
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
    kind: 'scrub' | 'grass' | 'tree' | 'pillar' | 'arch';
    scale: number;
    angle: number;
    tint: number;
  }[];
}

const W = 15000;
const H = 8000;
const TAU = Math.PI * 2;
// Keep a full largest-horse diameter plus room to steer between adjacent solid props.
const PROP_PASSAGE_CLEARANCE = HORSE.maxRadius * 2 + 48;

const clamp = (n: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, n));

const smooth = (start: number, end: number, value: number): number => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

function hash(seed: number, x: number, y: number): number {
  let n = (seed ^ Math.imul(x, 0x45d9f3b) ^ Math.imul(y, 0x119de1f3)) | 0;
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function noise(seed: number, x: number, y: number, scale: number): number {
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

  const junctionX = rng.range(10100, 10500);
  const junctionY = clamp((westY + eastY) / 2, 3800, 4200);
  const plateauTrailY = rng.range(1850, 2200);
  const junction = { x: junctionX, y: junctionY };
  const plateauEntry = { x: 10800, y: plateauTrailY };
  const plateauEnd = { x: 11600, y: plateauTrailY };
  const trail: readonly Vec2[] = [
    { x: towns[0].x + 850, y: westY },
    { x: 4200, y: westY },
    { x: 6100, y: junctionY },
    { x: 8000, y: junctionY },
    junction,
    { x: 11400, y: junctionY },
    { x: towns[1].x - 850, y: eastY },
  ];
  const sideTrail: readonly Vec2[] = [junction, plateauEntry, plateauEnd];
  const trailSegments = [trail, sideTrail].flatMap(route => route.slice(1).map((end, i) => ({
    start: route[i], end,
  })));

  const landmarks = new Rng(seed).fork(31);
  const arches = [{
    x: 9460 + landmarks.range(-100, 100), y: 5400 + landmarks.range(-100, 100),
    kind: 'arch', scale: 1.6, angle: .45, tint: 0xbc7246,
  }, {
    x: 11800 + landmarks.range(-120, 120), y: 2750 + landmarks.range(-100, 100),
    kind: 'arch', scale: 2.25, angle: 0, tint: 0xc05a32,
  }] as const;

  const water: { x: number; y: number; radius: number }[] = [];
  water.push({ x: 5200, y: 2200, radius: 155 });
  for (let i = 0; i < 9; i++) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const pond = {
        x: i < 3 ? rng.range(800, 5600) : rng.range(4500, 10600),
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
  const wash = { x: rng.range(7800, 9900), y: rng.range(2650, 5400), radius: 320 };

  const rimCurve = (x: number) => 230 * Math.sin((x - 9400) / 900) + 85 * Math.sin(x / 510);
  const washCenter = (x: number) => wash.y + 320 * Math.sin((x - wash.x) / 720);
  const washWeight = (x: number, y: number) => {
    const along = Math.abs(x - wash.x);
    if (along > 2100) return 0;
    return (1 - smooth(38, wash.radius * 0.62, Math.abs(y - washCenter(x))))
      * (1 - smooth(1150, 2100, along));
  };

  const valleyCenter = (x: number) => junctionY + 420 * Math.sin((x - junctionX) / 1550);
  const valleyFloor = (x: number, y: number) => Math.exp(-(((y - valleyCenter(x)) / 1000) ** 2));
  const grade = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
    Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
  const rawHeight = (x: number, y: number): number => {
    const canyonBlend = smooth(6800, 8700, x);
    const mesaX = smooth(9000, 10100, x);
    const edge = rimCurve(x);
    const mesaY = smooth(1010 + edge, 1350 + edge, y) * (1 - smooth(6660 + edge, 7010 + edge, y));
    const plateau = mesaX * mesaY;
    const broadNoise = 65 * noise(noiseSeed, x, y, 2100)
      + 30 * noise(noiseSeed ^ 0x15a4e35, x, y, 850)
      + 12 * noise(noiseSeed ^ 0x5bd1e99, x, y, 310);
    const valley = -335 * valleyFloor(x, y) * canyonBlend;
    const westernRoll = (135 * grade(x, y, 5200, 1500, 1400, 850)
      - 82 * grade(x, y, 6250, 5480, 1500, 1050)) * (1 - canyonBlend);
    const mesaHeight = plateau * (475 + 125 * noise(noiseSeed ^ 0x2f6e2b1, x, y, 2600));
    const ridge = plateau * 125 * Math.max(0, noise(noiseSeed ^ 0x3912ac7, x, y, 1250));
    const dryWash = -52 * washWeight(x, y);
    const ramp = smooth(8200, 11100, x) * 255;
    return broadNoise + westernRoll + valley + mesaHeight + ridge + ramp + dryWash;
  };

  const pondBeds = water.map(pond => ({ pond, floor: rawHeight(pond.x, pond.y) - 28 }));
  const grades = trailSegments.map(({ start, end }) => ({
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
      const influence = 1 - smooth(190, 520, Math.sqrt(distanceSq));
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
    const slope = Math.hypot(
      rawHeight(x + 55, y) - rawHeight(x - 55, y),
      rawHeight(x, y + 55) - rawHeight(x, y - 55),
    ) / 110;
    const rockFace = smooth(.12, .65, slope) * blend;
    const sedimentBand = blend > .35
      ? Math.sin((height + noise(noiseSeed ^ 0x891ab2, x, y, 900) * 55) / 82) * .055 + Math.sin(height / 29) * .034 * rockFace
      : 0;
    const tan = [.65 + variation, .55 + variation, .37 + variation];
    const meadow = [.39 + variation, .53 + variation, .31 + variation];
    const red = [
      .74 + variation + sedimentBand - rockFace * .19,
      .43 + variation + sedimentBand * .83 - rockFace * .16,
      .28 + variation + sedimentBand * .57 - rockFace * .11,
    ];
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
    const sand = Math.max(washWeight(x, y) * .45, valleyFloor(x, y) * blend * .34);
    const bank = water.some(pond => Math.hypot(x - pond.x, y - pond.y) < pond.radius * 1.27) ? .12 : 0;
    const sandTint = [.76, .61, .43];
    const bankTint = [.48, .52, .32];
    return base.map((channel, index) => {
      const dry = channel * (1 - sand) + sandTint[index] * sand;
      const shore = dry * (1 - bank) + bankTint[index] * bank;
      return shore * (1 - dirtBlend) + dirt[index] * dirtBlend;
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
    return closeToTrail(point, radius + 240)
      || arches.some(arch => distance(arch, point) < arch.scale * 132 + radius * .33)
      || water.some(pond => distance(point, pond) < pond.radius + radius * .4);
  };

  const levelEnoughForProps = ({ x, y }: Vec2) => Math.hypot(
    rawHeight(x + 45, y) - rawHeight(x - 45, y),
    rawHeight(x, y + 45) - rawHeight(x, y - 45),
  ) < 49;
  const rocks: Circle[] = [];
  const cacti: Circle[] = [];
  const cliffs: Segment[] = [];
  for (let index = 0; index < 480; index++) {
    const point = { x: rng.range(220, W - 220), y: rng.range(220, H - 220) };
    const rockRadius = rng.range(34, 100);
    const clearanceRadius = Math.max(rockRadius, 62);
    if (isReserved(point, rockRadius)) continue;
    const overlapsRock = rocks.some(rock => distance(point, rock) < rock.radius + clearanceRadius + PROP_PASSAGE_CLEARANCE);
    const overlapsCactus = cacti.some(cactus => distance(point, cactus) < cactus.radius + clearanceRadius + PROP_PASSAGE_CLEARANCE);
    if (overlapsRock || overlapsCactus) continue;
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

  const scenery: ProceduralTerrain['scenery'][number][] = [];
  const scrubColors = [0x356b35, 0x568743, 0x9a824d, 0x7b6a3f];
  const canyonColors = [0xa8462b, 0xc05a32, 0xd07a42, 0x8f3828];
  for (let cluster = 0; cluster < 82; cluster++) {
    const centerX = rng.range(350, W - 350);
    const centerY = rng.range(350, H - 350);
    const count = rng.int(4, 9);
    for (let index = 0; index < count; index++) {
      const x = clamp(centerX + rng.range(-260, 260), 80, W - 80);
      const y = clamp(centerY + rng.range(-220, 220), 80, H - 80);
      const point = { x, y };
      if (isReserved(point, 150)) continue;
      const canyonBlend = blendAt(x, y);
      const kind = canyonBlend > .58
        ? rng.weighted(['scrub', 'grass', 'pillar'] as const, [4, 3, 1.8])
        : rng.weighted(['scrub', 'grass', 'tree'] as const, [5, 3, 2]);
      const scale = rng.range(.7, 1.45);
      // Pillars are solid landscape obstacles. Reserve a rider-width passage around
      // them and all solid rocks/cacti while leaving soft scrub and grass decorative.
      const solidRadius = kind === 'pillar' ? scale * PASTURE_VIEW.units * .50 : 0;
      if (solidRadius && [...rocks, ...cacti].some(obstacle =>
        distance(point, obstacle) < solidRadius + obstacle.radius + PROP_PASSAGE_CLEARANCE)) continue;
      if (solidRadius && scenery.some(prop => prop.kind === 'pillar'
        && distance(point, prop) < solidRadius + prop.scale * PASTURE_VIEW.units * .50 + PROP_PASSAGE_CLEARANCE)) continue;
      scenery.push({
        x,
        y,
        kind,
        scale,
        angle: rng.range(0, TAU),
        tint: rng.pick(canyonBlend > .58 ? canyonColors : scrubColors),
      });
    }
  }
  // Keep tall props off sheer faces so the rock strata remain visible.
  for (const props of [rocks, cacti, scenery]) {
    for (let index = props.length - 1; index >= 0; index--) {
      if (!levelEnoughForProps(props[index])) props.splice(index, 1);
    }
  }
  scenery.push(...arches);

  const slopeLimit = .72;
  const footprintDirections = Array.from({ length: 8 }, (_, index) => ({
    x: Math.cos(index * Math.PI / 4), y: Math.sin(index * Math.PI / 4),
  }));
  const traversable = (from: Vec2, to: Vec2): boolean => {
    const length = distance(from, to);
    const steps = Math.max(1, Math.ceil(length / 90));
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
      if (slope > slopeLimit) return false;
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
        const limit = grade > slopeLimit ? grade + .02 : slopeLimit;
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
    sideTrails: [sideTrail],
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
