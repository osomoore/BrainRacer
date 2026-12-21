import { describe, expect, it } from 'vitest';
import { generateTerrain } from './proceduralTerrain';
import { HORSE, PASTURE_VIEW } from '../config';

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
      expect(t.sideTrails).toHaveLength(1);
      for (const town of t.towns) {
        expect(town.spawns.map(p => p.x)).toEqual([town.x - 500, town.x + 500]);
        expect(town.spawns.every(p => p.y === town.y)).toBe(true);
      }
      expect(t.regionAt(100, 4000)).toBe('scrubland');
      expect(t.regionAt(14900, 4000)).toBe('canyonlands');
      expect(t.blendAt(7500, 4000)).toBeGreaterThan(0);
      expect(t.blendAt(7500, 4000)).toBeLessThan(1);
      expect(Math.abs(t.heightAt(12000, 1500) - t.heightAt(12000, 900))).toBeGreaterThan(220);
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
      for (const sideTrail of t.sideTrails) {
        for (let i = 1; i < sideTrail.length; i++) {
          expect(t.traversable(sideTrail[i - 1], sideTrail[i])).toBe(true);
          expect(t.resolveMove(sideTrail[i - 1], sideTrail[i], 42)).toEqual(sideTrail[i]);
        }
      }
      expect(t.scenery.some(p => p.kind === 'arch' && p.scale > 2)).toBe(true);
      expect(t.scenery.every(p => Number.isInteger(p.tint) && p.tint >= 0 && p.tint <= 0xffffff)).toBe(true);
      expect(t.water.some(p => Math.abs(p.x-5200)<1 && Math.abs(p.y-2200)<1)).toBe(true);
    }
  });

  it('has gentle western rises and a higher canyon plateau reached by the side trail', () => {
    const terrain = generateTerrain(7);
    expect(terrain.heightAt(5200, 1500) - terrain.heightAt(6250, 5480)).toBeGreaterThan(120);
    const [junction, entry, top] = terrain.sideTrails[0];
    expect(terrain.heightAt(top.x, top.y) - terrain.heightAt(junction.x, junction.y)).toBeGreaterThan(240);
    expect(terrain.traversable(junction, entry)).toBe(true);
    expect(terrain.traversable(entry, top)).toBe(true);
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
        ...terrain.scenery.filter(prop => prop.kind === 'pillar').map(prop => ({
          x: prop.x, y: prop.y, radius: prop.scale * PASTURE_VIEW.units * .50,
        })),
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

  it('retreats a full rider footprint from both mesa rims and the east perimeter', () => {
    const t = generateTerrain(7);
    for (const [from, to] of [
      [{ x: 9600, y: 1500 }, { x: 9600, y: 950 }],
      [{ x: 9600, y: 6500 }, { x: 9600, y: 7150 }],
      [{ x: t.width - 300, y: 4000 }, { x: t.width + 200, y: 4000 }],
    ] as const) {
      const resolved = t.resolveMove(from, to);
      expect(resolved).not.toEqual(to);
      expect(t.traversable(from, resolved)).toBe(true);
      expect(resolved.x).toBeGreaterThanOrEqual(135);
      expect(resolved.x).toBeLessThanOrEqual(t.width - 135);
      expect(resolved.y).toBeGreaterThanOrEqual(135);
      expect(resolved.y).toBeLessThanOrEqual(t.height - 135);
    }
  });

  it('can back away after a glancing approach from the mesa top and the floor', () => {
    const terrain = generateTerrain(7);
    for (const [startY, direction] of [[1600, -1], [950, 1], [6500, 1], [7150, -1]]) {
      const start = { x: 11600, y: startY };
      let point = start;
      for (let frame = 0; frame < 100; frame++) {
        point = terrain.resolveMove(point, { x: point.x + 1, y: point.y + direction * 8 }, 42);
      }
      expect(Math.abs(point.y - startY)).toBeGreaterThan(50);
      expect(Math.abs(point.y - startY)).toBeLessThan(650);
      const edge = point;
      for (let frame = 0; frame < 20; frame++) {
        point = terrain.resolveMove(point, { x: point.x, y: point.y - direction * 8 }, 42);
      }
      expect((edge.y - point.y) * direction).toBeGreaterThan(125);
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
