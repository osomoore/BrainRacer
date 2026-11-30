/**
 * Ramp styles: pure geometry of the math segment (ground outline + the car's path) for h0 -> h1.
 * `MathSpan` carries everything needed (world px x range, heights in units). `u` is the fraction of the drive TIME
 * through the segment (see `duration`). Angles: Phaser convention (y down), climbing = negative.
 * The car path is the wheel-contact line.
 */
import { STUNT_GEOM } from '../config';
import type { Pt, StyleId } from '../core/types';

export interface MathSpan { x0: number; x1: number; h0: number; h1: number; unitPx: number; groundY: number }
export interface CarPose { x: number; y: number; angle: number; airborne: boolean }

export interface StyleGeom {
  /** Segment length (px) for a signed height change in units. */
  length(delta: number): number;
  /** Ground outline for the span (x0 .. x1). `gaps` = x ranges with no ground (jump). */
  /** `len` overrides the style's own length (live-ramp panels keep a fixed length). */
  ground(x0: number, h0: number, h1: number, unitPx: number, groundY: number, len?: number): { top: Pt[]; gaps: [number, number][] };
  /** Seconds to drive the span at cruise `speed`. */
  duration(span: MathSpan, speed: number): number;
  carPath(span: MathSpan, u: number, speed?: number): CarPose;
}

const clamp01 = (u: number): number => Math.min(1, Math.max(0, u));
const yOf = (groundY: number, unitPx: number, h: number): number => groundY - h * unitPx;
const spanOf = (x0: number, h0: number, h1: number, unitPx: number, groundY: number, length: number): MathSpan =>
  ({ x0, x1: x0 + length, h0, h1, unitPx, groundY });

// ---------------------------------------------------------------- stairs

const stairs: StyleGeom = {
  length: (d) => Math.max(STUNT_GEOM.mathMin.stairs, STUNT_GEOM.mathPerUnit.stairs * Math.abs(d)),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? stairs.length(h1 - h0);
    const n = Math.round(Math.abs(h1 - h0));
    const sg = Math.sign(h1 - h0);
    const top: Pt[] = [{ x: x0, y: yOf(groundY, unitPx, h0) }];
    if (n > 0) {
      const w = len / n;
      for (let j = 1; j <= n; j++) {
        // Rising: noses on the car line at x0 + j*w. Falling: risers start at x0 so noses lie on the line too.
        const rx = sg > 0 ? x0 + j * w : x0 + (j - 1) * w;
        top.push({ x: rx, y: yOf(groundY, unitPx, h0 + sg * (j - 1)) });
        top.push({ x: rx, y: yOf(groundY, unitPx, h0 + sg * j) });
      }
    }
    top.push({ x: x0 + len, y: yOf(groundY, unitPx, h1) });
    return { top: dedupe(top), gaps: [] };
  },
  duration(s, speed) { return Math.hypot(s.x1 - s.x0, (s.h1 - s.h0) * s.unitPx) / speed; },
  carPath(s, u) {
    u = clamp01(u);
    const y0 = yOf(s.groundY, s.unitPx, s.h0);
    const y1 = yOf(s.groundY, s.unitPx, s.h1);
    return { x: s.x0 + u * (s.x1 - s.x0), y: y0 + u * (y1 - y0), angle: Math.atan2(y1 - y0, s.x1 - s.x0), airborne: false };
  },
};

// ---------------------------------------------------------------- ramp (straight slope, rounded ends)

/** Height fraction s(u) and slope s'(u) of a straight ramp with parabolic ends. */
function ease(u: number): { s: number; ds: number } {
  const e = STUNT_GEOM.rampEase;
  const k = 1 / (2 * e * (1 - e));
  if (u < e) return { s: k * u * u, ds: 2 * k * u };
  if (u > 1 - e) return { s: 1 - k * (1 - u) * (1 - u), ds: 2 * k * (1 - u) };
  return { s: (u - e / 2) / (1 - e), ds: 1 / (1 - e) };
}

const RAMP_SAMPLES = 28;

const ramp: StyleGeom = {
  length: (d) => Math.max(STUNT_GEOM.mathMin.ramp, STUNT_GEOM.mathPerUnit.ramp * Math.abs(d)),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? ramp.length(h1 - h0);
    const top: Pt[] = [];
    const n = h1 === h0 ? 1 : RAMP_SAMPLES;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      top.push({ x: x0 + u * len, y: yOf(groundY, unitPx, h0 + (h1 - h0) * ease(u).s) });
    }
    return { top, gaps: [] };
  },
  duration(s, speed) {
    const len = s.x1 - s.x0;
    let path = 0;
    let prev = { x: 0, y: 0 };
    for (let i = 1; i <= RAMP_SAMPLES; i++) {
      const u = i / RAMP_SAMPLES;
      const p = { x: u * len, y: (s.h1 - s.h0) * s.unitPx * ease(u).s };
      path += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
    }
    return path / speed;
  },
  carPath(s, u) {
    u = clamp01(u);
    const len = s.x1 - s.x0;
    const dPx = (s.h1 - s.h0) * s.unitPx;
    const { s: f, ds } = ease(u);
    return { x: s.x0 + u * len, y: yOf(s.groundY, s.unitPx, s.h0) - dPx * f, angle: Math.atan2(-dPx * ds, len), airborne: false };
  },
};

// ---------------------------------------------------------------- jump

export interface JumpSolution {
  /** Kicker tilt (rad, up) and its end point (launch point), world px. */
  alpha: number; kx: number; ky: number;
  /** Launch velocity (px/s, vy up) and flight time (s). */
  vx: number; vy: number; flight: number;
  /** Target (x1, y of h1). */
  tx: number; ty: number;
}

/** Solve kicker + ballistic arc that lands exactly at (x1, h1). The apex is above both ends. */
export function solveJump(s: MathSpan): JumpSolution {
  const g = STUNT_GEOM.gravity;
  const K = STUNT_GEOM.jumpKicker;
  const y0 = yOf(s.groundY, s.unitPx, s.h0);
  const ty = yOf(s.groundY, s.unitPx, s.h1);
  const rad = (d: number): number => (d * Math.PI) / 180;
  const compute = (alpha: number): JumpSolution & { theta: number } => {
    const kx = s.x0 + K * Math.cos(alpha);
    const ky = y0 - K * Math.sin(alpha);
    const D = s.x1 - kx;
    const dh = ky - ty; // target height above the launch point (up positive)
    // Long flat jumps fly higher so the car never zips across faster than a normal jump.
    const clear = Math.max(dh > 0 ? STUNT_GEOM.jumpApexUp : STUNT_GEOM.jumpApexDown, D * STUNT_GEOM.jumpApexPerPx);
    const apex = Math.max(dh, 0) + clear;
    const vy = Math.sqrt(2 * g * apex);
    const flight = vy / g + Math.sqrt((2 * (apex - dh)) / g);
    const vx = D / flight;
    return { alpha, kx, ky, vx, vy, flight, tx: s.x1, ty, theta: Math.atan2(vy, vx) };
  };
  let alpha = rad(30);
  const lo = rad(STUNT_GEOM.jumpKickerMinDeg);
  const hi = rad(STUNT_GEOM.jumpKickerMaxDeg);
  for (let i = 0; i < 8; i++) alpha = Math.min(hi, Math.max(lo, compute(alpha).theta));
  return compute(alpha);
}

const jump: StyleGeom = {
  length: (d) => STUNT_GEOM.mathMin.jump + Math.max(STUNT_GEOM.mathPerUnit.jump, STUNT_GEOM.jumpExtraPerUnit) * Math.abs(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const sp = spanOf(x0, h0, h1, unitPx, groundY, fixed ?? jump.length(h1 - h0));
    const j = solveJump(sp);
    return {
      top: [{ x: x0, y: yOf(groundY, unitPx, h0) }, { x: j.kx, y: j.ky }],
      gaps: [[j.kx, sp.x1]],
    };
  },
  duration(s, speed) {
    return STUNT_GEOM.jumpKicker / speed + solveJump(s).flight;
  },
  carPath(s, u, speed = STUNT_GEOM.speed) {
    const j = solveJump(s);
    const kt = STUNT_GEOM.jumpKicker / speed;
    const total = kt + j.flight;
    const t = clamp01(u) * total;
    if (u >= 1) return { x: j.tx, y: j.ty, angle: -Math.atan2(j.vy - STUNT_GEOM.gravity * j.flight, j.vx), airborne: true };
    if (t < kt) {
      const d = t * speed;
      return { x: s.x0 + d * Math.cos(j.alpha), y: yOf(s.groundY, s.unitPx, s.h0) - d * Math.sin(j.alpha), angle: -j.alpha, airborne: false };
    }
    const tau = t - kt;
    const vy = j.vy - STUNT_GEOM.gravity * tau;
    return { x: j.kx + j.vx * tau, y: j.ky - (j.vy * tau - 0.5 * STUNT_GEOM.gravity * tau * tau), angle: -Math.atan2(vy, j.vx), airborne: true };
  },
};

function dedupe(pts: Pt[]): Pt[] {
  return pts.filter((p, i) => i === 0 || p.x !== pts[i - 1].x || p.y !== pts[i - 1].y);
}

export const STYLE_GEOM: Record<StyleId, StyleGeom> = { stairs, ramp, jump };
