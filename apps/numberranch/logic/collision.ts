/**
 * Collision foundation (pure, Phaser-free). This is the groundwork the horse/lasso job builds on: circles
 * for riders/horses/rocks/cactus, line segments for cliffs/canyon walls. No Matter physics, no restitution,
 * no stun — a bump costs a little speed and nothing else (docs/NUMBER_RANCH.md decision 3).
 */
import type { Circle, MovingCircle, Segment, Vec2 } from './types';

/** True if two circles overlap (squared distance only; no sqrt). */
export function circlesOverlap(a: Circle, b: Circle): boolean {
  const dx = a.x - b.x, dy = a.y - b.y;
  const r = a.radius + b.radius;
  return dx * dx + dy * dy < r * r;
}

/**
 * Positional push-apart weighted by mass. Position only: no restitution, no reflection, and crucially
 * NO flat speed cost — scaling velocity on every frame of contact is what makes grazing an obstacle
 * feel sticky, because the cost compounds for as long as the circles touch. Cancelling the overlap is
 * already proportional: a head-on hit cancels all forward progress, a shallow graze cancels almost
 * none. Returns true if the pair was overlapping (and so was resolved).
 */
export function resolveCircleCircle(a: MovingCircle, b: MovingCircle): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;
  const dist = Math.sqrt(distSq);
  // Coincident centers: push along an arbitrary fixed axis so nothing divides by zero.
  const nx = dist > 1e-6 ? dx / dist : 1;
  const ny = dist > 1e-6 ? dy / dist : 0;
  const overlap = minDist - dist;
  const totalMass = a.mass + b.mass;
  const aShare = totalMass > 0 ? b.mass / totalMass : 0.5;
  const bShare = 1 - aShare;
  a.x -= nx * overlap * aShare;
  a.y -= ny * overlap * aShare;
  b.x += nx * overlap * bShare;
  b.y += ny * overlap * bShare;
  return true;
}

/** Closest point on segment [a,b] to point p (handles the degenerate zero-length segment). */
export function closestPointOnSegment(p: Vec2, seg: Segment): Vec2 {
  const abx = seg.bx - seg.ax, aby = seg.by - seg.ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-9) return { x: seg.ax, y: seg.ay };
  const t = Math.max(0, Math.min(1, ((p.x - seg.ax) * abx + (p.y - seg.ay) * aby) / lenSq));
  return { x: seg.ax + abx * t, y: seg.ay + aby * t };
}

/**
 * Push a circle out of a wall segment and zero the velocity component driving it back in, so a mover
 * slides along the wall. Using the closest point (which degenerates to an endpoint near a corner) means
 * the same push-out logic naturally handles corners without ever catching.
 */
export function resolveCircleSegment(c: MovingCircle, seg: Segment): boolean {
  const cp = closestPointOnSegment({ x: c.x, y: c.y }, seg);
  const dx = c.x - cp.x, dy = c.y - cp.y;
  const distSq = dx * dx + dy * dy;
  if (distSq >= c.radius * c.radius) return false;
  const dist = Math.sqrt(distSq);
  const nx = dist > 1e-6 ? dx / dist : 1;
  const ny = dist > 1e-6 ? dy / dist : 0;
  const push = c.radius - dist;
  c.x += nx * push;
  c.y += ny * push;
  const vn = c.vx * nx + c.vy * ny;
  if (vn < 0) { c.vx -= vn * nx; c.vy -= vn * ny; }
  return true;
}

/**
 * Uniform-grid broadphase (style of `NodeIndex` in src/entities/policeAI.ts): cheap insert, cheap
 * radius query, and a nearest-N query. Rebuild once per frame with `build`.
 * (`nearestN` was written for the flick-targeting that decision 21 removed; it still serves the
 * collision and herd queries.)
 */
export class SpatialGrid<T extends { x: number; y: number }> {
  private cells = new Map<number, T[]>();

  constructor(private readonly cellSize: number) {}

  private key(cx: number, cy: number): number { return (cx + 100_000) * 1_000_003 + (cy + 100_000); }

  clear(): void { this.cells.clear(); }

  insert(item: T): void {
    const k = this.key(Math.floor(item.x / this.cellSize), Math.floor(item.y / this.cellSize));
    const arr = this.cells.get(k);
    if (arr) arr.push(item); else this.cells.set(k, [item]);
  }

  /** Rebuilds the grid from scratch (cheap: items move every frame). */
  build(items: readonly T[]): void {
    this.clear();
    for (const item of items) this.insert(item);
  }

  /** All items whose cell lies within `radius` of (x, y). Approximate (cell-granular): callers re-check
   *  the exact distance/shape themselves, same as any broadphase. */
  queryRadius(x: number, y: number, radius: number): T[] {
    const minCx = Math.floor((x - radius) / this.cellSize), maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize), maxCy = Math.floor((y + radius) / this.cellSize);
    const out: T[] = [];
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const arr = this.cells.get(this.key(cx, cy));
        if (arr) out.push(...arr);
      }
    }
    return out;
  }

  /**
   * The `n` items nearest (x, y), nearest first. Expands in rings of cells (like `NodeIndex.nearest`)
   * until at least `n` candidates are found AND the ring already searched is far enough out that no
   * closer item could be hiding in an unsearched cell.
   */
  nearestN(x: number, y: number, n: number, maxRings = 64): T[] {
    if (n <= 0) return [];
    const cx = Math.floor(x / this.cellSize), cy = Math.floor(y / this.cellSize);
    const candidates: { item: T; d2: number }[] = [];
    const seen = new Set<number>();
    for (let r = 0; r <= maxRings; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const k = this.key(cx + dx, cy + dy);
          if (seen.has(k)) continue;
          seen.add(k);
          const arr = this.cells.get(k);
          if (!arr) continue;
          for (const item of arr) {
            const ddx = item.x - x, ddy = item.y - y;
            candidates.push({ item, d2: ddx * ddx + ddy * ddy });
          }
        }
      }
      if (candidates.length >= n) {
        candidates.sort((a, b) => a.d2 - b.d2);
        const safeDist = r * this.cellSize;
        if (candidates[n - 1].d2 <= safeDist * safeDist) break;
      }
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    return candidates.slice(0, n).map((c) => c.item);
  }
}
