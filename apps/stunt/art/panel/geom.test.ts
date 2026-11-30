import { describe, expect, it } from 'vitest';
import { chunks, clipPolyline, extendPolyline, risers, stairPolyline, subtractRanges, treads, yOnPolyline } from './geom';

describe('polyline helpers', () => {
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: -100 }];
  it('interpolates and clips', () => {
    expect(yOnPolyline(pts, 150)).toBe(-50);
    const c = clipPolyline(pts, 50, 150);
    expect(c[0]).toEqual({ x: 50, y: 0 });
    expect(c[c.length - 1]).toEqual({ x: 150, y: -50 });
  });
  it('extends flat', () => {
    const e = extendPolyline(pts, -50, 300);
    expect(e[0]).toEqual({ x: -50, y: 0 });
    expect(e[e.length - 1]).toEqual({ x: 300, y: -100 });
  });
  it('subtracts gaps', () => {
    expect(subtractRanges(0, 100, [[20, 40], [60, 80]])).toEqual([[0, 20], [40, 60], [80, 100]]);
    expect(subtractRanges(0, 100, [[-10, 120]])).toEqual([]);
  });
  it('chunks cover the range', () => {
    const c = chunks(0, 2500, 1024);
    expect(c[0][0]).toBe(0); expect(c[c.length - 1][1]).toBe(2500);
    for (const [a, b] of c) expect(b - a).toBeLessThanOrEqual(1024);
  });
  it('stairs have n risers and n treads', () => {
    const s = stairPolyline(100, 400, 500, 230, 3);
    expect(risers(s, 100, 400)).toBe(3);
    expect(treads(s, 100, 400).length).toBe(3);
    expect(s[s.length - 1]).toEqual({ x: 400, y: 230 });
  });
});
