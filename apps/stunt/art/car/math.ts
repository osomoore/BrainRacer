/** Pure car math: fit scale, angle unwrapping, wheel spin, piece launch table and kinematics. No Phaser. */
import { STUNT_CAR } from '../../config';

export type PieceKind = 'body' | 'wheel' | 'spring' | 'bumper' | 'engine' | 'extra';

export const TAU = Math.PI * 2;

export function kindOfAspect(aspect: string | undefined): PieceKind {
  switch (aspect) {
    case 'wheels': return 'wheel';
    case 'springs': return 'spring';
    case 'bumpers': return 'bumper';
    case 'engine': return 'engine';
    case 'body': case 'paint': case 'shape': return 'body';
    default: return 'extra';
  }
}

/** Uniform scale that makes the rig exactly `fitHeight` tall. */
export function fitScale(fitHeight: number, rigHeight: number): number {
  return rigHeight > 0 ? fitHeight / rigHeight : 1;
}

/** Wrap an angle difference into (-PI, PI]. */
export function wrapAngle(a: number): number {
  const m = ((a % TAU) + TAU) % TAU;
  return m > Math.PI ? m - TAU : m;
}

/** The angle equal to `next` (mod 2π) that is closest to `prev`: keeps loops continuous. */
export function unwrapAngle(prev: number, next: number): number {
  return prev + wrapAngle(next - prev);
}

/** Wheel rotation (rad) for a distance travelled. */
export function spinDelta(distance: number, radius: number): number {
  return radius > 0 ? distance / radius : 0;
}

export function clampSpeed(vx: number, vy: number, max: number): { vx: number; vy: number } {
  const s = Math.hypot(vx, vy);
  if (s <= max || s === 0) return { vx, vy };
  const k = max / s;
  return { vx: vx * k, vy: vy * k };
}

/** Small seeded generator for cosmetic jitter (same crash looks the same). */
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

export interface Launch { vx: number; vy: number; vr: number; bounce: number; roll: boolean }

/**
 * Comic launch velocities for one piece. `impact` is the car's velocity at the crash (px/s); `along` is the piece's
 * position along the car, -1 (rear) .. 1 (front). Everything bounces BACK from the way the car was heading.
 */
export function launchFor(kind: PieceKind, along: number, impact: { vx: number; vy: number }, rnd: () => number): Launch {
  const s = Math.max(Math.hypot(impact.vx, impact.vy), STUNT_CAR.minImpact);
  const dir = impact.vx < 0 ? -1 : 1;
  const back = -dir;
  const r = rnd();
  const f = (along + 1) / 2;
  const bounce = STUNT_CAR.bounce[kind] ?? 0.45;
  let l: Launch;
  switch (kind) {
    case 'body':
      l = { vx: back * s * (0.36 + 0.14 * r), vy: -(380 + 0.2 * s), vr: back * (5 + 4 * r), bounce, roll: false };
      break;
    case 'wheel':
      l = { vx: back * s * (0.18 + 0.5 * f) * (0.8 + 0.4 * r), vy: -(260 + 300 * r), vr: 0, bounce, roll: true };
      break;
    case 'spring':
      l = { vx: back * s * (0.1 + 0.22 * r), vy: -(650 + 250 * r), vr: (r - 0.5) * 7, bounce, roll: false };
      break;
    case 'bumper':
      l = { vx: back * s * (0.3 + 0.3 * f + 0.15 * r), vy: -(420 + 250 * r), vr: back * (6 + 6 * r) * (along >= 0 ? 1 : -1), bounce, roll: false };
      break;
    case 'engine':
      l = { vx: back * s * (0.25 + 0.2 * r), vy: -(600 + 250 * r), vr: (r < 0.5 ? -1 : 1) * (4 + 4 * r), bounce, roll: false };
      break;
    default:
      l = { vx: back * s * (0.15 + 0.4 * r) + (rnd() - 0.5) * 160, vy: -(350 + 400 * rnd()), vr: (rnd() - 0.5) * 16, bounce, roll: false };
  }
  const c = clampSpeed(l.vx, l.vy, STUNT_CAR.maxSpeed);
  return { ...l, vx: c.vx, vy: c.vy };
}

export interface PieceState {
  x: number; y: number; vx: number; vy: number; rot: number; vr: number;
  /** Current / full contact radius. */
  r: number; R: number;
  bounce: number; roll: boolean;
}

/** One kinematics step: gravity, floor bounce, drag; wheels keep rolling (vr tied to vx on the floor). */
export function stepPiece(p: PieceState, dt: number, floorY: number): void {
  if (p.r < p.R) p.r = Math.min(p.R, p.r + STUNT_CAR.radiusGrow * dt);
  p.vy += STUNT_CAR.gravity * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.rot += p.vr * dt;
  if (p.y + p.r >= floorY) {
    p.y = floorY - p.r;
    if (p.vy > 0) {
      p.vy = -p.vy * p.bounce;
      if (-p.vy < STUNT_CAR.restSpeed) p.vy = 0;
    }
    if (p.roll) {
      p.vx *= Math.exp(-STUNT_CAR.rollDrag * dt);
      p.vr = p.r > 0 ? p.vx / p.r : 0;
    } else {
      p.vx *= Math.exp(-STUNT_CAR.slideDrag * dt);
      p.vr *= Math.exp(-STUNT_CAR.spinDrag * dt);
    }
  }
  const c = clampSpeed(p.vx, p.vy, STUNT_CAR.maxSpeed);
  p.vx = c.vx; p.vy = c.vy;
}
