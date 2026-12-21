import { describe, expect, it } from 'vitest';
import { generateTerrain, landmarkRadius } from './proceduralTerrain';
import { HORSE } from '../config';

describe('procedural Number Ranch terrain', () => {
  it('is deterministic for a seed and varies with a different seed', () => {
    const a = generateTerrain(1234), b = generateTerrain(1234);
    expect(a.rocks).toEqual(b.rocks);
    expect(a.scenery).toEqual(b.scenery);
    expect([a.heightAt(5000, 2000), a.colorAt(5000, 2000)]).toEqual([b.heightAt(5000, 2000), b.colorAt(5000, 2000)]);
    expect(generateTerrain(1235).rocks).not.toEqual(a.rocks);
  });

  it('provides two broad town pads, a smooth regional blend, and a rideable graded route', () => {
    for (const seed of [1, 42, 2026, 0x7fffffff]) {
      const t = generateTerrain(seed);
      expect(t.width).toBeGreaterThanOrEqual(15000);
      expect(t.height).toBeGreaterThanOrEqual(8000);
      expect(t.towns.map(x => x.id)).toEqual(['scrubland', 'canyonlands']);
      expect(t.sideTrails).toHaveLength(7);
      for (const town of t.towns) {
        expect(town.spawns.map(p => p.x)).toEqual([town.x - 500, town.x + 500]);
        expect(town.spawns.every(p => p.y === town.y)).toBe(true);
      }
      expect(t.regionAt(100, 4000)).toBe('scrubland');
      expect(t.regionAt(14900, 4000)).toBe('canyonlands');
      expect(t.blendAt(7500, 4000)).toBeGreaterThan(0);
      expect(t.blendAt(7500, 4000)).toBeLessThan(1);
      expect(t.colorAt(1800, 2200)[1]).toBeGreaterThan(t.colorAt(1800, 2200)[0] * 0.65);
      expect(t.colorAt(12500, 2500)[0]).toBeGreaterThan(t.colorAt(12500, 2500)[1]);
      for (const town of t.towns) {
        const center = t.heightAt(town.x, town.y);
        for (const [dx, dy] of [[-850, 0], [850, 0], [0, -750], [0, 750]]) {
          expect(Math.abs(t.heightAt(town.x + dx, town.y + dy) - center)).toBeLessThan(12);
        }
      }
      for (let i = 1; i < t.trail.length; i++) {
        const start = t.trail[i - 1], end = t.trail[i];
        expect(t.resolveMove(start, end, 42)).toEqual(end);
        expect(t.resolveMove(end, start, 42)).toEqual(start);
        for (const shoulder of [-120, 0, 120]) {
          expect(t.traversable({ x: start.x, y: start.y + shoulder },
            { x: end.x, y: end.y + shoulder })).toBe(true);
        }
      }
      for (const [branch, sideTrail] of t.sideTrails.entries()) {
        for (let i = 1; i < sideTrail.length; i++) {
          const message = `seed ${seed}, branch ${branch}, segment ${i}`;
          expect(t.traversable(sideTrail[i - 1], sideTrail[i]), message).toBe(true);
          expect(t.resolveMove(sideTrail[i - 1], sideTrail[i], HORSE.maxRadius), message).toEqual(sideTrail[i]);
          expect(t.resolveMove(sideTrail[i], sideTrail[i - 1], HORSE.maxRadius), message).toEqual(sideTrail[i - 1]);
        }
      }
      expect(t.scenery.some(p => p.kind === 'arch' && p.scale > 2)).toBe(true);
      expect(t.scenery.every(p => Number.isInteger(p.tint) && p.tint >= 0 && p.tint <= 0xffffff)).toBe(true);
      expect(t.water.some(p => Math.abs(p.x-5200)<1 && Math.abs(p.y-2200)<1)).toBe(true);
    }
  });

  it('connects two main loops, two cut-throughs, two blind branches and an upper saddle', () => {
    const terrain = generateTerrain(7);
    const [north, south, northCut, southCut, box, pocket, upper] = terrain.sideTrails;
    for (const route of [north, south]) expect(terrain.trail).toContainEqual(route[0]);
    expect(north).toContainEqual(northCut[0]);
    expect(terrain.trail).toContainEqual(northCut.at(-1));
    expect(terrain.trail).toContainEqual(southCut[0]);
    expect(south).toContainEqual(southCut.at(-1));
    expect(south).toContainEqual(box[0]);
    expect(north).toContainEqual(pocket[0]);
    expect(north).toContainEqual(upper[0]);
    expect(north).toContainEqual(upper.at(-1));
    const [start, end] = [upper[0], upper.at(-1)!];
    const high = Math.max(...upper.map(p => terrain.heightAt(p.x, p.y)));
    expect(high - Math.max(terrain.heightAt(start.x, start.y), terrain.heightAt(end.x, end.y))).toBeGreaterThan(395);
    expect(terrain.heightAt(5200, 1500) - terrain.heightAt(6250, 5480)).toBeGreaterThan(120);
  });

  it('keeps props and scenery away from towns and the trail', () => {
    const t = generateTerrain(77);
    const circles = [...t.rocks, ...t.cacti];
    for (const town of t.towns) for (const obstacle of circles) {
      expect(Math.hypot((obstacle.x-town.x)/1300,(obstacle.y-town.y)/1050)).toBeGreaterThan(0.9);
    }
    for (const point of t.scenery) {
      expect(t.towns.every(town=>Math.hypot((point.x-town.x)/1300,(point.y-town.y)/1050)>0.9)).toBe(true);
    }
    expect(t.scenery.length).toBeGreaterThan(200);
    expect(t.water.length).toBeGreaterThan(0);
    expect(t.cliffs).toHaveLength(4);
  });

  it('leaves a largest-horse-width passage between solid generated props', () => {
    const clearance = HORSE.maxRadius * 2 + 48;
    for (const seed of [7, 77, 2026]) {
      const terrain = generateTerrain(seed);
      const solids = [
        ...terrain.rocks,
        ...terrain.cacti,
        ...terrain.scenery.map(prop => ({ ...prop, radius: landmarkRadius(prop.kind, prop.scale) }))
          .filter(prop => prop.radius > 0),
      ];
      for (let i = 0; i < solids.length; i++) {
        for (let j = i + 1; j < solids.length; j++) {
          const a = solids[i], b = solids[j];
          const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
          expect(gap, `${seed}: ${JSON.stringify(a)} ${JSON.stringify(b)}`)
            .toBeGreaterThanOrEqual(clearance);
        }
      }
    }
  });

  it('blocks steep cliff crossings from both sides and allows backing away', () => {
    for (const seed of [7, 42, 77, 2026]) {
      const t = generateTerrain(seed);
      const floor = { x: 9280, y: 4350 };
      const rim = { x: 9280, y: 3240 };
      expect(t.heightAt(rim.x, rim.y) - t.heightAt(floor.x, floor.y)).toBeGreaterThan(660);
      expect(t.traversable(floor, rim)).toBe(false);
      for (const [from, to] of [[floor, rim], [rim, floor]]) {
        const stop = t.resolveMove(from, to, HORSE.maxRadius);
        expect(Math.abs(stop.y - from.y)).toBeGreaterThan(80);
        expect(Math.abs(stop.y - to.y)).toBeGreaterThan(140);
        const back = { x: from.x, y: (from.y + stop.y) / 2 };
        expect(t.resolveMove(stop, back, HORSE.maxRadius)).toEqual(back);
      }
      const east = t.width - 80 - HORSE.maxRadius;
      expect(t.resolveMove({ x: east - 100, y: 4100 }, { x: t.width + 100, y: 4100 }, HORSE.maxRadius))
        .toEqual({ x: east, y: 4100 });
    }
  });

  it('varies opposing rim heights while keeping tall cliffs dominant', () => {
    for (const seed of [7, 42, 77, 2026]) {
      const terrain = generateTerrain(seed);
      const pairs: [number, number][] = [];
      for (const route of [terrain.trail, ...terrain.sideTrails.slice(0, 4)]) {
        for (let i = 2; i < route.length - 2; i += 2) {
          const center = route[i];
          if (center.x < 8950 || center.x > 13600) continue;
          const dx = route[i + 1].x - route[i - 1].x;
          const dy = route[i + 1].y - route[i - 1].y;
          const length = Math.hypot(dx, dy);
          const base = terrain.heightAt(center.x, center.y);
          const rim = (side: number) => Math.max(...[450, 550, 650, 750, 850, 950, 1050].map(offset =>
            terrain.heightAt(center.x - side * offset * dy / length, center.y + side * offset * dx / length) - base));
          const pair: [number, number] = [rim(1), rim(-1)];
          // Open basins and junctions can lack a cliff on one or both sides.
          if (Math.min(...pair) > 525) pairs.push(pair);
        }
      }
      const walls = pairs.flat();
      expect(walls.filter(height => height > 1000).length, `seed ${seed}`).toBeGreaterThan(walls.length / 2);
      expect(pairs.some(([left, right]) => Math.max(left, right) < 970), `seed ${seed}`).toBe(true);
      expect(pairs.filter(([left, right]) => Math.abs(left - right) < 240).length, `seed ${seed}`)
        .toBeGreaterThan(pairs.length / 2);
    }
  });

  it('places distinct canyon landmarks and an oasis away from the town pads', () => {
    for (const seed of [7, 42, 77, 2026]) {
      const t = generateTerrain(seed);
      expect(new Set(t.scenery.map(p => p.kind))).toEqual(
        new Set(['spire', 'hoodoo', 'balanced', 'arch', 'scrub', 'grass', 'tree']));
      expect(t.water.some(p => p.x > 7500)).toBe(true);
    }
  });

  it('includes all four exact perimeter rails in the collision edge list', () => {
    const t = generateTerrain(7);
    expect(t.cliffs).toContainEqual({ ax: 80, ay: 80, bx: t.width - 80, by: 80 });
    expect(t.cliffs).toContainEqual({ ax: t.width - 80, ay: 80, bx: t.width - 80, by: t.height - 80 });
    expect(t.cliffs).toContainEqual({ ax: t.width - 80, ay: t.height - 80, bx: 80, by: t.height - 80 });
    expect(t.cliffs).toContainEqual({ ax: 80, ay: t.height - 80, bx: 80, by: 80 });
  });
});
