/** Seeded, Phaser-free two-region terrain for Number Ranch. */
import { Rng } from '../../../src/core/rng';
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
  // Keep this legacy order for height grading, packed dirt, and prop clearance.
  const gradingTrail: readonly Vec2[] = [
    ...trail.slice(0, 5),
    plateauEntry,
    plateauEnd,
    plateauEntry,
    junction,
    ...trail.slice(5),
  ];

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
      const clearOfTrail = gradingTrail.slice(0, -1).every((point, index) =>
        segmentDistanceSq(pond.x, pond.y, point, gradingTrail[index + 1]) > (pond.radius + 520) ** 2,
      );
      if (clearOfTowns && clearOfTrail) {
        water.push(pond);
        break;
      }
    }
  }
  const wash = { x: rng.range(7800, 9900), y: rng.range(2650, 5400), radius: 320 };

  const rawHeight = (x: number, y: number): number => {
    const canyonBlend = smooth(6800, 8700, x);
    const mesaX = smooth(9000, 10100, x);
    const mesaY = smooth(1050, 1650, y) * (1 - smooth(6250, 6950, y));
    const plateau = mesaX * mesaY;
    const broadNoise = 65 * noise(noiseSeed, x, y, 2100)
      + 30 * noise(noiseSeed ^ 0x15a4e35, x, y, 850)
      + 12 * noise(noiseSeed ^ 0x5bd1e99, x, y, 310);
    const valley = -230 * Math.exp(-Math.pow((y - (4000 + 500 * Math.sin(x / 1700))) / 1000, 2))
      * canyonBlend;
    const mesaHeight = plateau * (330 + 95 * noise(noiseSeed ^ 0x2f6e2b1, x, y, 2600));
    const ridge = plateau * 125 * Math.max(0, noise(noiseSeed ^ 0x3912ac7, x, y, 1250));
    const washDistance = Math.hypot((x - wash.x) * .72, y - wash.y);
    const dryWash = -65 * (1 - smooth(wash.radius * .45, wash.radius, washDistance));
    const ramp = smooth(8200, 11100, x) * 255;
    return broadNoise + valley + mesaHeight + ridge + ramp + dryWash;
  };

  const heightAt = (x: number, y: number): number => {
    const worldX = clamp(x, 0, W);
    const worldY = clamp(y, 0, H);
    let height = rawHeight(worldX, worldY);
    let nearestDistanceSq = Infinity;
    let nearestSegmentIndex = 0;
    let nearestSegmentT = 0;

    for (let index = 0; index < gradingTrail.length - 1; index++) {
      const start = gradingTrail[index];
      const end = gradingTrail[index + 1];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const t = clamp(((worldX - start.x) * dx + (worldY - start.y) * dy) / (dx * dx + dy * dy), 0, 1);
      const offsetX = worldX - start.x - t * dx;
      const offsetY = worldY - start.y - t * dy;
      const segmentDistanceSqValue = offsetX * offsetX + offsetY * offsetY;
      if (segmentDistanceSqValue < nearestDistanceSq) {
        nearestDistanceSq = segmentDistanceSqValue;
        nearestSegmentIndex = index;
        nearestSegmentT = t;
      }
    }

    const trailDistance = Math.sqrt(nearestDistanceSq);
    const trailBlend = 1 - smooth(190, 520, trailDistance);
    if (trailBlend > 0) {
      const start = gradingTrail[nearestSegmentIndex];
      const end = gradingTrail[nearestSegmentIndex + 1];
      const startHeight = rawHeight(start.x, start.y);
      const endHeight = rawHeight(end.x, end.y);
      const trailHeight = startHeight * (1 - nearestSegmentT) + endHeight * nearestSegmentT;
      height = height * (1 - trailBlend) + trailHeight * trailBlend;
    }

    for (const town of towns) {
      const dx = (worldX - town.x) / 1250;
      const dy = (worldY - town.y) / 1100;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < 1.5625) {
        const townBlend = 1 - smooth(.85, 1.25, Math.sqrt(distanceSq));
        height = height * (1 - townBlend) + rawHeight(town.x, town.y) * townBlend;
      }
    }

    for (const pond of water) {
      const dx = worldX - pond.x;
      const dy = worldY - pond.y;
      const basinRadius = pond.radius * .78;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < basinRadius * basinRadius) {
        height -= 28 * (1 - smooth(0, basinRadius, Math.sqrt(distanceSq)));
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
    const greenPatch = smooth(.25, .85, noise(noiseSeed ^ 0x335a2b1, x, y, 1450)) * (1 - blend);
    const slope = Math.hypot(
      rawHeight(x + 55, y) - rawHeight(x - 55, y),
      rawHeight(x, y + 55) - rawHeight(x, y - 55),
    ) / 110;
    const rockFace = smooth(.12, .65, slope) * blend;
    const sedimentBand = blend > .35
      ? Math.sin((height + noise(noiseSeed ^ 0x891ab2, x, y, 900) * 55) / 82) * .055
      : 0;
    const tan = [.59 + variation, .50 + variation, .31 + variation];
    const meadow = [.29 + variation, .48 + variation, .20 + variation];
    const red = [
      .71 + variation + sedimentBand - rockFace * .07,
      .34 + variation + sedimentBand * .5 - rockFace * .045,
      .21 + variation + sedimentBand * .2 - rockFace * .03,
    ];
    const scrub = tan.map((channel, index) => channel * (1 - greenPatch) + meadow[index] * greenPatch);
    const base = scrub.map((channel, index) => channel * (1 - blend) + red[index] * blend);
    let trailDistanceSq = Infinity;
    for (let index = 0; index < gradingTrail.length - 1; index++) {
      trailDistanceSq = Math.min(
        trailDistanceSq,
        segmentDistanceSq(x, y, gradingTrail[index], gradingTrail[index + 1]),
      );
    }
    const dirtBlend = 1 - smooth(135, 310, Math.sqrt(trailDistanceSq));
    const dirt = [.58, .39, .22];
    return base.map((channel, index) =>
      channel * (1 - dirtBlend) + dirt[index] * dirtBlend,
    ) as [number, number, number];
  };

  const closeToTrail = (point: Vec2, clearance: number): boolean => {
    for (let index = 0; index < gradingTrail.length - 1; index++) {
      if (segmentDistanceSq(point.x, point.y, gradingTrail[index], gradingTrail[index + 1]) < clearance * clearance) {
        return true;
      }
    }
    return false;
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
    return closeToTrail(point, radius + 240);
  };

  const rocks: Circle[] = [];
  const cacti: Circle[] = [];
  const cliffs: Segment[] = [];
  for (let index = 0; index < 480; index++) {
    const point = { x: rng.range(220, W - 220), y: rng.range(220, H - 220) };
    const radius = rng.range(34, 100);
    if (isReserved(point, radius)) continue;
    const overlapsRock = rocks.some(rock => distance(point, rock) < rock.radius + radius + 24);
    const overlapsCactus = cacti.some(cactus => distance(point, cactus) < cactus.radius + radius + 24);
    if (overlapsRock || overlapsCactus) continue;
    if (rng.chance(.48)) rocks.push({ ...point, radius });
    else cacti.push({ ...point, radius: rng.range(30, 62) });
  }

  // Visible cliff batches follow the upper and lower mesa rims; no random invisible wall fragments.
  for (const rimY of [1180, 6860]) {
    for (let batch = 0; batch < 5; batch++) {
      const batchX = 9700 + batch * 930 + rng.range(-100, 100);
      if (Math.abs(batchX - junctionX) < 1250) continue;
      const segmentCount = rng.int(2, 4);
      for (let index = 0; index < segmentCount; index++) {
        const y = rimY + rng.range(-100, 100);
        const length = rng.range(210, 390);
        const x = batchX + index * length * .72;
        cliffs.push({ ax: x, ay: y, bx: x + length, by: y + rng.range(-50, 50) });
      }
    }
  }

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
        ? rng.weighted(['scrub', 'grass', 'pillar', 'arch'] as const, [2, 2, 4, 1])
        : rng.weighted(['scrub', 'grass', 'tree'] as const, [5, 3, 2]);
      scenery.push({
        x,
        y,
        kind,
        scale: rng.range(.7, 1.45),
        angle: rng.range(0, TAU),
        tint: rng.pick(canyonBlend > .58 ? canyonColors : scrubColors),
      });
    }
  }
  scenery.push({
    x: 11800 + rng.range(-120, 120),
    y: 2750 + rng.range(-100, 100),
    kind: 'arch',
    scale: 2.25,
    angle: 0,
    tint: 0xc05a32,
  });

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
      if (slope > .72) return false;
    }
    return true;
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
    water,
    scenery,
  };
}
