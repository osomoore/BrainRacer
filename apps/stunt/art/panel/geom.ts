/** Pure polyline helpers for the ground art (no Phaser). */
import type { Pt } from '../../core/types';

/** Linear interpolation of a left-to-right polyline's y at x (clamped at the ends). */
export function yOnPolyline(pts: readonly Pt[], x: number): number {
  if (!pts.length) return 0;
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (x <= b.x) return b.x === a.x ? Math.min(a.y, b.y) : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  }
  return pts[pts.length - 1].y;
}

/** The part of a polyline between x0 and x1 (cut with interpolated end points). */
export function clipPolyline(pts: readonly Pt[], x0: number, x1: number): Pt[] {
  const out: Pt[] = [{ x: x0, y: yOnPolyline(pts, x0) }];
  for (const p of pts) if (p.x > x0 && p.x < x1) out.push(p);
  out.push({ x: x1, y: yOnPolyline(pts, x1) });
  return out;
}

/** Extend a polyline flat to cover [l, r]. */
export function extendPolyline(pts: readonly Pt[], l: number, r: number): Pt[] {
  if (!pts.length) return [];
  const out = [...pts];
  if (out[0].x > l) out.unshift({ x: l, y: out[0].y });
  const last = out[out.length - 1];
  if (last.x < r) out.push({ x: r, y: last.y });
  return out;
}

/** Subtract [a,b] gap ranges from [l,r]. */
export function subtractRanges(l: number, r: number, gaps: readonly (readonly [number, number])[]): [number, number][] {
  let ranges: [number, number][] = [[l, r]];
  for (const [ga, gb] of gaps) {
    const next: [number, number][] = [];
    for (const [a, b] of ranges) {
      if (gb <= a || ga >= b) { next.push([a, b]); continue; }
      if (ga > a) next.push([a, ga]);
      if (gb < b) next.push([gb, b]);
    }
    ranges = next;
  }
  return ranges.filter(([a, b]) => b - a > 1);
}

/** Split [a,b] into chunks no wider than w. */
export function chunks(a: number, b: number, w: number): [number, number][] {
  const n = Math.max(1, Math.ceil((b - a) / w));
  const out: [number, number][] = [];
  let left = a;
  for (let i = 1; i <= n; i++) {
    const right = i === n ? b : Math.round(a + ((b - a) * i) / n);
    out.push([left, right]);
    left = right;
  }
  return out;
}

/** Bounds for a local canvas band, preserving the old dirt cutoff near the ground line. */
export function groundBand(pts: readonly Pt[], above: number, below: number, cutoff: number): [number, number] {
  let min = Infinity, max = -Infinity;
  for (const { y } of pts) {
    min = Math.min(min, y);
    max = Math.max(max, y);
  }
  return [Math.floor(min - above), Math.min(Math.ceil(max + below), cutoff)];
}

/** Clip a rectangle to a world-aligned tile grid; x/y are the world position, u/v the source crop. */
export function* tiledRect(x: number, y: number, w: number, h: number, tileW: number, tileH: number) {
  const right = x + w, bottom = y + h;
  for (let ty = Math.floor(y / tileH) * tileH; ty < bottom; ty += tileH) {
    const top = Math.max(ty, y), height = Math.min(ty + tileH, bottom) - top;
    for (let tx = Math.floor(x / tileW) * tileW; tx < right; tx += tileW) {
      const left = Math.max(tx, x);
      yield { x: left, y: top, u: left - tx, v: top - ty, w: Math.min(tx + tileW, right) - left, h: height };
    }
  }
}

/**
 * Synthetic stair-step polyline for a math segment: `n` treads, riser at the start of each tread.
 * Used when the supplied ground is not already stepped.
 */
export function stairPolyline(x0: number, x1: number, y0: number, y1: number, n: number): Pt[] {
  const pts: Pt[] = [{ x: x0, y: y0 }];
  for (let i = 1; i <= n; i++) {
    const xa = x0 + ((x1 - x0) * (i - 1)) / n, xb = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    pts.push({ x: xa, y: pts[pts.length - 1].y }, { x: xa, y }, { x: xb, y });
  }
  return pts;
}

/** Tread runs (flat parts) of a stepped polyline inside [x0,x1], left to right. */
export function treads(pts: readonly Pt[], x0: number, x1: number): { x0: number; x1: number; y: number }[] {
  const out: { x0: number; x1: number; y: number }[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (Math.abs(a.y - b.y) < 1 && b.x - a.x > 4 && a.x >= x0 - 1 && b.x <= x1 + 1) out.push({ x0: a.x, x1: b.x, y: a.y });
  }
  return out;
}

/** Number of near-vertical risers inside [x0,x1]. */
export function risers(pts: readonly Pt[], x0: number, x1: number): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) > 4 && a.x >= x0 - 2 && a.x <= x1 + 2) n++;
  }
  return n;
}

/** Deterministic small PRNG (cosmetic variation only). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Keep a left-to-right polyline strictly increasing in x (drops vertical risers and duplicates). */
export function monotone(pts: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) if (!out.length || p.x > out[out.length - 1].x + 0.01) out.push(p);
  return out;
}

/** Polyline moved `d` px along its (averaged) normal; positive `d` = down (+y side) for a left-to-right line. */
export function offsetPolyline(pts: readonly Pt[], d: number): Pt[] {
  const p = monotone(pts);
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    return { x: q.x - (dy / len) * d, y: q.y + (dx / len) * d };
  });
}

export interface PathStep { x: number; y: number; ang: number; /** Arc length from the polyline start. */ s: number }

/** Points every `step` px of arc length along a left-to-right polyline, with the tangent angle there. */
export function walkPolyline(pts: readonly Pt[], step: number): PathStep[] {
  const p = monotone(pts), out: PathStep[] = [];
  let acc = 0, next = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    while (next <= acc + len) {
      const u = len ? (next - acc) / len : 0;
      out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, ang, s: next });
      next += step;
    }
    acc += len;
  }
  return out;
}
