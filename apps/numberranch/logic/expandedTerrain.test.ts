import { describe, expect, it } from 'vitest';
import { WORLD_STREAM } from '../config';
import { createExpandedTerrain, isRegionKey } from './expandedTerrain';
import { consumeHabitatSlot, emptyHerdLedger } from './habitatHerd';
import type { Vec2 } from './types';

const seeds = [7, 2468, 98765];
const span = WORLD_STREAM.regionSize;

function crossing(world: ReturnType<typeof createExpandedTerrain>, a: Vec2, b: Vec2): [Vec2, Vec2] {
  const start = world.region(a.x, a.y).key;
  for (let i = 0; i < 500; i++) {
    const at = { x: a.x + (b.x - a.x) * i / 500, y: a.y + (b.y - a.y) * i / 500 };
    const after = { x: a.x + (b.x - a.x) * (i + 1) / 500, y: a.y + (b.y - a.y) * (i + 1) / 500 };
    if (world.region(after.x, after.y).key !== start) return [at, after];
  }
  throw new Error('No region boundary found');
}

describe('expanded Number Ranch geography', () => {
  it.each(seeds)('keeps seeded towns and terrain deterministic across load order (%i)', seed => {
    const a = createExpandedTerrain(seed, () => false), b = createExpandedTerrain(seed, () => false);
    const samples = [[-2, 0], [-1, -3], [0, 0], [1, 0], [3, 3], [345, -120]];
    for (const [col, row] of samples) {
      const x = 2500 + col * span, y = 4000 + row * span;
      const region = a.region(x, y);
      expect(region).toMatchObject({ col, row });
      expect(isRegionKey(region.key)).toBe(true);
      expect(a.townFor(region.key)).toEqual(b.townAt(x, y));
      expect(a.waterAt(x, y)).toBe('dry');
      expect(a.heightAt(x + 240, y + 159)).toBe(b.heightAt(x + 240, y + 159));
    }
    const sample = a.chunkAt(-17, 220);
    for (let i = 0; i < 130; i++) a.chunkAt(i, 1000);
    expect(a.chunkAt(-17, 220)).toEqual(sample);
  });

  it.each(seeds)('keeps the populated road open and fences unfinished regions (%i)', seed => {
    let fences = false;
    const world = createExpandedTerrain(seed, () => fences);
    const [roadFrom, roadTo] = crossing(world, { x: 2500, y: 4000 }, { x: 52500, y: 4000 });
    roadFrom.x -= 160;
    roadTo.x += 160;
    expect(world.resolveMove(roadFrom, roadTo, 42, true)).toEqual(roadTo);
    fences = true;
    expect(world.resolveMove(roadFrom, roadTo, 42, true)).toEqual(roadTo);

    let optionalBarrierFound = false;
    for (const offset of [-5500, -3200, 3200, 5500]) {
      fences = false;
      const [before, after] = crossing(world, { x: 2500, y: 4000 + offset }, { x: 52500, y: 4000 + offset });
      before.x -= 160;
      after.x += 160;
      if (world.resolveMove(before, after, 42, true).x !== after.x) continue;
      fences = true;
      const blocked = world.resolveMove(before, after, 42, true);
      expect(world.region(blocked.x, blocked.y).key).toBe('scrubland');
      optionalBarrierFound = true;
      break;
    }
    expect(optionalBarrierFound).toBe(true);

    let unfinished: [Vec2, Vec2] | undefined;
    for (let row = 1; row < 14 && !unfinished; row++) {
      const a = { x: 2500, y: 4000 + row * span }, b = { x: 52500, y: a.y };
      if (!world.region(b.x, b.y).populated) unfinished = crossing(world, a, b);
    }
    expect(unfinished).toBeDefined();
    const [from, to] = unfinished!;
    from.x -= 400;
    to.x += 400;
    fences = false;
    const stop = world.resolveMove(from, to, 42, true);
    expect(stop.x).toBeLessThan(to.x);
    expect(world.region(stop.x, stop.y).populated).toBe(true);
    const size = WORLD_STREAM.chunkSize;
    const fenceCount = [-1, 0, 1].reduce((n, dx) => n + world.chunkAt(Math.floor(stop.x / size) + dx,
      Math.floor(stop.y / size)).cliffs.length, 0);
    expect(fenceCount).toBeGreaterThan(0);
  });

  it.each(seeds)('keeps the upper canyon ramp and most of the main route rideable (%i)', seed => {
    const world = createExpandedTerrain(seed, () => false);
    const upper = world.sideTrails.at(-1)!;
    const first = upper[3], last = upper[11];
    expect(world.heightAt(last.x, last.y) - world.heightAt(first.x, first.y)).toBeGreaterThan(260);
    const main = world.trail.slice(1, -1);
    const reached = main.slice(1).filter((point, i) => {
      const moved = world.resolveMove(main[i], point, 42, true);
      return Math.hypot(moved.x - point.x, moved.y - point.y) < 22;
    });
    expect(reached.length).toBeGreaterThan(main.length * .74);
  });
});

it('keeps only the most recently consumed herd slots across long trips', () => {
  let ledger = emptyHerdLedger();
  for (let i = 0; i < 500; i++) ledger = consumeHabitatSlot(ledger, `h:${i}:0`, 40, WORLD_STREAM.maxSavedVacancies);
  expect(Object.keys(ledger.slots)).toHaveLength(WORLD_STREAM.maxSavedVacancies);
  expect(ledger.slots['h:499:0'].readyAt).toBe(40);
  expect(ledger.slots['h:0:0']).toBeUndefined();
});

it('rides through streams, requires swimming in medium rivers, and blocks deep water', () => {
  const world = createExpandedTerrain(7, () => false);
  const stream = { x: 23144, y: 16900 }, swim = { x: -22000, y: 1000 };
  const bank = { x: -76248, y: 118720 }, deep = { x: -76220, y: 118720 };
  const bridge = { x: 27456, y: 3900 };
  for (const [point, water] of [[stream, 'stream'], [swim, 'swim'], [bank, 'dry'], [deep, 'deep'], [bridge, 'bridge']] as const) {
    expect(world.waterAt(point.x, point.y)).toBe(water);
  }
  for (const start of [stream, bridge]) {
    const finish = { x: start.x + 16, y: start.y };
    expect(world.resolveMove(start, finish)).toEqual(finish);
  }
  const halfway = { x: swim.x + 16, y: swim.y };
  expect(world.resolveMove(swim, halfway)).toEqual(swim);
  expect(world.resolveMove(swim, halfway, 42, true)).toEqual(halfway);
  expect(world.resolveMove(bank, deep, 42, true).x).toBeLessThan(deep.x);
});
