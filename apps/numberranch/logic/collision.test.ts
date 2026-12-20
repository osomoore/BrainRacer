import { describe, expect, it } from 'vitest';
import { circlesOverlap, closestPointOnSegment, resolveCircleCircle, resolveCircleSegment, SpatialGrid } from './collision';
import type { MovingCircle } from './types';

const moving = (x: number, y: number, radius: number, vx = 0, vy = 0, mass = 1): MovingCircle => ({ x, y, radius, vx, vy, mass });

describe('circlesOverlap', () => {
  it('is false when far apart', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 10 }, { x: 100, y: 0, radius: 10 })).toBe(false);
  });
  it('is true when overlapping', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 10 }, { x: 15, y: 0, radius: 10 })).toBe(true);
  });
  it('is false when exactly touching (strict overlap)', () => {
    expect(circlesOverlap({ x: 0, y: 0, radius: 10 }, { x: 20, y: 0, radius: 10 })).toBe(false);
  });
});

describe('resolveCircleCircle', () => {
  it('does nothing when not overlapping', () => {
    const a = moving(0, 0, 10, 50, 0);
    const b = moving(100, 0, 10, -50, 0);
    expect(resolveCircleCircle(a, b)).toBe(false);
    expect(a).toMatchObject({ x: 0, y: 0, vx: 50 });
  });

  it('pushes equal-mass circles apart symmetrically along the center line', () => {
    const a = moving(0, 0, 10, 100, 0);
    const b = moving(15, 0, 10, -100, 0);
    const hit = resolveCircleCircle(a, b);
    expect(hit).toBe(true);
    expect(a.x).toBeLessThan(0);
    expect(b.x).toBeGreaterThan(15);
    // Separation restored to exactly radius sum.
    expect(b.x - a.x).toBeCloseTo(20, 5);
  });

  it('weights the push by mass: the heavier circle barely moves', () => {
    const a = moving(0, 0, 10, 0, 0, 1000); // heavy, immovable-ish
    const b = moving(15, 0, 10, 0, 0, 1);   // light
    resolveCircleCircle(a, b);
    expect(Math.abs(a.x)).toBeLessThan(0.1);
    expect(b.x).toBeGreaterThan(19); // the light one gets pushed almost the whole way
  });

  it('never bleeds speed on contact (a flat per-frame cost is what feels sticky)', () => {
    const a = moving(0, 0, 10, 100, 0);
    const b = moving(15, 0, 10, -100, 0);
    resolveCircleCircle(a, b);
    expect(a.vx).toBe(100);
    expect(b.vx).toBe(-100);
  });

  it('cancels overlap proportionally: a shallow graze displaces far less than a head-on hit', () => {
    // Head-on: centers 15 apart on the x axis, 5 of overlap all along the travel direction.
    const headOnA = moving(0, 0, 10);
    const headOnB = moving(15, 0, 10, 0, 0, 1e6);
    resolveCircleCircle(headOnA, headOnB);
    const headOnPush = Math.abs(headOnA.x - 0);

    // Graze: mostly offset perpendicular to travel, so very little of the push opposes it.
    const grazeA = moving(0, 0, 10);
    const grazeB = moving(2, 18, 10, 0, 0, 1e6);
    resolveCircleCircle(grazeA, grazeB);
    const grazePushAlongX = Math.abs(grazeA.x - 0);

    expect(grazePushAlongX).toBeLessThan(headOnPush);
  });

  it('handles exactly-coincident centers without NaN', () => {
    const a = moving(5, 5, 10);
    const b = moving(5, 5, 10);
    expect(() => resolveCircleCircle(a, b)).not.toThrow();
    expect(Number.isFinite(a.x)).toBe(true);
    expect(Number.isFinite(b.x)).toBe(true);
  });
});

describe('closestPointOnSegment', () => {
  it('clamps to an endpoint when the projection falls outside the segment', () => {
    const seg = { ax: 0, ay: 0, bx: 100, by: 0 };
    expect(closestPointOnSegment({ x: -50, y: 20 }, seg)).toEqual({ x: 0, y: 0 });
    expect(closestPointOnSegment({ x: 150, y: 20 }, seg)).toEqual({ x: 100, y: 0 });
  });
  it('projects perpendicular onto the middle of the segment', () => {
    const seg = { ax: 0, ay: 0, bx: 100, by: 0 };
    expect(closestPointOnSegment({ x: 50, y: 30 }, seg)).toEqual({ x: 50, y: 0 });
  });
});

describe('resolveCircleSegment', () => {
  it('does nothing when clear of the wall', () => {
    const c = moving(50, 100, 10, 0, 50);
    expect(resolveCircleSegment(c, { ax: 0, ay: 0, bx: 100, by: 0 })).toBe(false);
  });

  it('pushes the circle out to exactly its radius from the wall', () => {
    const c = moving(50, 4, 10, 0, -40);
    resolveCircleSegment(c, { ax: 0, ay: 0, bx: 100, by: 0 });
    expect(c.y).toBeCloseTo(10, 5);
  });

  it('removes only the into-wall velocity component, leaving the along-wall component (sliding)', () => {
    const c = moving(50, 4, 10, 30, -40); // moving right-and-into the horizontal wall
    resolveCircleSegment(c, { ax: 0, ay: 0, bx: 100, by: 0 });
    expect(c.vx).toBeCloseTo(30, 5); // along-wall speed is untouched
    expect(c.vy).toBeGreaterThanOrEqual(0); // into-wall component removed, never reflected negative-to-positive overshoot
  });

  it('pushes out from a corner (segment endpoint) without catching', () => {
    // Circle center near the END of the segment, off to the side — closest point is the endpoint itself.
    const c = moving(106, 6, 10);
    const hit = resolveCircleSegment(c, { ax: 0, ay: 0, bx: 100, by: 0 });
    expect(hit).toBe(true);
    const dx = c.x - 100, dy = c.y - 0;
    expect(Math.hypot(dx, dy)).toBeCloseTo(10, 4);
  });
});

describe('SpatialGrid', () => {
  it('queryRadius finds items in nearby cells and excludes far ones', () => {
    const grid = new SpatialGrid<{ x: number; y: number; id: string }>(100);
    const items = [
      { x: 0, y: 0, id: 'near' },
      { x: 5000, y: 5000, id: 'far' },
    ];
    grid.build(items);
    const found = grid.queryRadius(0, 0, 50).map((i) => i.id);
    expect(found).toContain('near');
    expect(found).not.toContain('far');
  });

  it('nearestN returns the closest N items in distance order', () => {
    const grid = new SpatialGrid<{ x: number; y: number; id: string }>(100);
    const items = [
      { x: 10, y: 0, id: 'a' },
      { x: 500, y: 0, id: 'b' },
      { x: -30, y: 0, id: 'c' },
      { x: 5, y: 5, id: 'd' },
    ];
    grid.build(items);
    const nearest = grid.nearestN(0, 0, 2).map((i) => i.id);
    expect(nearest).toEqual(['d', 'a']);
  });

  it('nearestN handles negative coordinates and empty grids', () => {
    const grid = new SpatialGrid<{ x: number; y: number }>(100);
    expect(grid.nearestN(0, 0, 3)).toEqual([]);
    grid.build([{ x: -250, y: -250 }, { x: -10, y: -10 }]);
    const nearest = grid.nearestN(0, 0, 1);
    expect(nearest).toEqual([{ x: -10, y: -10 }]);
  });

  it('rebuilding with build() clears stale entries', () => {
    const grid = new SpatialGrid<{ x: number; y: number; id: string }>(100);
    grid.build([{ x: 0, y: 0, id: 'first' }]);
    grid.build([{ x: 1000, y: 1000, id: 'second' }]);
    expect(grid.queryRadius(0, 0, 50)).toEqual([]);
    expect(grid.queryRadius(1000, 1000, 50).map((i) => i.id)).toEqual(['second']);
  });
});
