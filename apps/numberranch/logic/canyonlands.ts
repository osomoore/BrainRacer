import { Rng } from '../../../src/core/rng';
import type { Vec2 } from './types';

const GRID = 40;
const START = 7000;
const WALL = 245;
const FLOOR = -160;
export const CANYON_MAX_HEIGHT = 1450;
const MAX_WALL_IRREGULARITY = 60;

export function smoothStep(start: number, end: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

type Section = Vec2 & { width: number };
const section = (x: number, y: number, width: number): Section => ({ x, y, width });

/** Sample a smooth centerline with variable canyon width. */
function channel(points: Section[]): Section[] {
  const result = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], d = points[Math.min(i + 2, points.length - 1)];
    const count = Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 190);
    const curve = (p: number, q: number, r: number, s: number, t: number) =>
      q + t * ((r - p) * .5 + t * (p - 2.5 * q + 2 * r - .5 * s
        + t * ((s - p) * .5 + 1.5 * (q - r))));
    for (let j = 1; j < count; j++) {
      const t = j / count;
      result.push({
        x: curve(a.x, b.x, c.x, d.x, t), y: curve(a.y, b.y, c.y, d.y, t),
        width: b.width + (c.width - b.width) * t,
      });
    }
    result.push(c);
  }
  return result;
}

export function buildCanyonlands(seed: number, entranceY: number, town: Vec2, width: number, height: number,
  noise: (x: number, y: number, scale: number) => number) {
  const rng = new Rng(seed).fork(44);
  const knot = (x: number, y: number, breadth: number) =>
    section(x + rng.range(-145, 145), y + rng.range(-155, 155), breadth * rng.range(.91, 1.09));

  const gate = section(7280, entranceY, 420);
  const fork = knot(8430, 3800, 455);
  const elbow = knot(9540, 4390, 295);
  const cross = knot(10530, 3760, 550);
  const approach = section(town.x - 930, town.y, 490);
  const main = channel([gate, fork, elbow, cross, approach]);
  const northWest = knot(8900, 2370, 285);
  const northBasin = knot(9900, 1770, 640);
  const narrows = knot(11080, 2330, 255);
  const northEast = knot(12370, 1910, 490);
  const southWest = knot(9110, 5570, 270);
  const southBasin = knot(10120, 6280, 650);
  const southCross = knot(11220, 5520, 300);
  const southEast = knot(12810, 5810, 495);
  const north = channel([fork, northWest, northBasin, narrows, northEast, knot(13410, 2920, 390),
    section(town.x + 1050, town.y - 140, 530)]);
  const south = channel([fork, southWest, southBasin, southCross, southEast, knot(13870, 5230, 310),
    section(town.x + 1060, town.y + 220, 530)]);
  const northCut = channel([narrows, knot(10220, 2950, 270), cross]);
  const southCut = channel([cross, knot(10820, 4630, 275), southCross]);
  const box = channel([southCross, knot(11350, 6690, 300), knot(12150, 7060, 430)]);
  const pocket = channel([northWest, knot(8150, 1820, 270), knot(8200, 1000, 350)]);
  const saddle = knot(11250, 815, 460);
  const upper = channel([northBasin,
    section(northBasin.x + 200, northBasin.y - 515, 300),
    knot(10500, 820, 320), saddle, knot(11875, 865, 340),
    section(northEast.x - 150, northEast.y - 535, 300), northEast]);
  const routes = [main, north, south, northCut, southCut, box, pocket, upper];

  // Rim elevation is shared geology on both sides of a route. Width belongs to
  // the channel spline and never feeds the height of a neighboring mesa.
  const erosion = new Rng(seed).fork(57);
  const lowReach = (route: Section[], fraction: number) => {
    const i = Math.round((route.length - 1) * (fraction + erosion.range(-.025, .025)));
    const center = route[i];
    const dx = route[i + 1].x - route[i - 1].x;
    const dy = route[i + 1].y - route[i - 1].y;
    const length = Math.hypot(dx, dy);
    return { x: center.x, y: center.y, tx: dx / length, ty: dy / length,
      along: erosion.range(800, 1100), across: erosion.range(1450, 1700), depth: erosion.range(490, 640) };
  };
  const lowerRims = [lowReach(main, .40), lowReach(north, .56), lowReach(south, .68)];

  const columns = 1 + Math.ceil((width - START) / GRID);
  const rows = 1 + Math.ceil(height / GRID);
  const field = new Float32Array(columns * rows);
  const floor = new Float32Array(field.length).fill(Infinity);
  const lowerBank = new Float32Array(field.length).fill(1200);
  const bank = new Float32Array(field.length);
  const irregularity = new Int8Array(field.length);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = START + col * GRID, y = row * GRID;
      irregularity[row * columns + col] = Math.round(MAX_WALL_IRREGULARITY
        * (.68 * noise(x, y, 312) + .32 * noise(x, y, 109)));
    }
  }
  for (const route of routes) {
    bank.fill(Infinity);
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const lengthSq = dx * dx + dy * dy;
      const padding = Math.max(a.width, b.width) + (route === upper ? WALL + MAX_WALL_IRREGULARITY : 1240);
      const left = Math.max(0, Math.floor((Math.min(a.x, b.x) - START - padding) / GRID));
      const right = Math.min(columns - 1, Math.ceil((Math.max(a.x, b.x) - START + padding) / GRID));
      const top = Math.max(0, Math.floor((Math.min(a.y, b.y) - padding) / GRID));
      const bottom = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + padding) / GRID));
      for (let row = top; row <= bottom; row++) {
        for (let col = left; col <= right; col++) {
          const x = col * GRID + START - a.x, y = row * GRID - a.y;
          const t = Math.max(0, Math.min(1, (x * dx + y * dy) / lengthSq));
          const clearance = Math.hypot(x - t * dx, y - t * dy) - (a.width + t * (b.width - a.width));
          const index = row * columns + col;
          if (clearance < bank[index]) bank[index] = clearance;
        }
      }
    }
    for (let i = 0; i < floor.length; i++) {
      // Rise away from the banks of the lower canyons. This gives the saddle two
      // grades that meet the low routes at floor height, even when the seed moves a fork.
      const lift = route === upper ? Math.min(585, .50 * Math.max(0, lowerBank[i])) : 0;
      if (bank[i] < WALL + MAX_WALL_IRREGULARITY) {
        const wall = bank[i] + irregularity[i] * smoothStep(45, WALL, bank[i]);
        const cut = FLOOR + (CANYON_MAX_HEIGHT - FLOOR) * smoothStep(0, WALL, wall) + lift;
        floor[i] = Math.min(floor[i], cut);
      }
      lowerBank[i] = Math.min(lowerBank[i], bank[i]);
    }
  }

  const cliffTop = rng.range(1040, 1190);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = START + col * GRID, y = row * GRID;
      const index = row * columns + col;
      const warp = 130 * noise(x, y, 850);
      const mass = smoothStep(7450, 8620, x + warp) * (1 - smoothStep(13750, 14850, x + warp))
        * smoothStep(70, 430, y + warp) * (1 - smoothStep(7210, 7800, y + warp));
      const streetBasin = Math.hypot((x - town.x) / 1410, (y - town.y) / 1260);
      const townFloor = FLOOR + (CANYON_MAX_HEIGHT - FLOOR) * smoothStep(.93, 1.19, streetBasin);
      let loss = 0;
      for (const rim of lowerRims) {
        const dx = x - rim.x, dy = y - rim.y;
        const along = Math.abs(dx * rim.tx + dy * rim.ty) / rim.along;
        const across = Math.abs(dy * rim.tx - dx * rim.ty) / rim.across;
        loss = Math.max(loss, rim.depth * (1 - smoothStep(.28, 1, along)) * (1 - smoothStep(.57, 1, across)));
      }
      const ridge = cliffTop + 145 * noise(x, y, 2080) + 85 * noise(x, y, 780) + 48 * noise(x, y, 220);
      const rimHeight = Math.max(570, Math.min(CANYON_MAX_HEIGHT - 30, ridge - loss));
      const rock = -60 + mass * (rimHeight + 60);
      const grit = 19 * noise(x, y, 520) + 10 * noise(x, y, 180);
      field[index] = Math.min(rock, townFloor, floor[index]) + grit;
    }
  }

  function heightAt(x: number, y: number): number {
    const gx = Math.max(0, Math.min(columns - 1.001, (x - START) / GRID));
    const gy = Math.max(0, Math.min(rows - 1.001, y / GRID));
    const col = Math.floor(gx), row = Math.floor(gy);
    const i = row * columns + col, fx = gx - col, fy = gy - row;
    const a = field[i] + fx * (field[i + 1] - field[i]);
    const b = field[i + columns] + fx * (field[i + columns + 1] - field[i + columns]);
    return a + fy * (b - a);
  }

  return {
    main, sideTrails: routes.slice(1), heightAt,
    basins: [northBasin, southBasin, northEast, southEast, box.at(-1)!],
    archSites: [northWest, elbow, southCross],
  };
}
