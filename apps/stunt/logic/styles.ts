/**
 * Ramp styles for the MATH segment (start height -> arrival height). Pure ground shapes; the run sim (logic/run.ts)
 * drives the car over them. `curve` = smooth S-ramp; `jump` = curved kicker, a gap, and the exit platform at the
 * arrival height, with the kicker setting the exact speed that lands the car on that platform.
 * `stairs` / `ramp` are legacy looks kept for dev scenes.
 */
import { STUNT_GEOM } from '../config';
import type { Pt, StyleId } from '../core/types';
import { launchSpeed } from './features';

export interface MathSpan { x0: number; x1: number; h0: number; h1: number; unitPx: number; groundY: number }

export interface StyleGround {
  top: Pt[];
  gaps: [number, number][];
  /** Kicker zone: the car's speed is set to `speed` on [x0, x1]. */
  kick?: { x0: number; x1: number; speed: number };
}

export interface StyleGeom {
  /** Horizontal length of the math segment for a height change (units). */
  length(delta: number): number;
  /** `len` overrides the style's own length (live-ramp panels keep a fixed length). */
  ground(x0: number, h0: number, h1: number, unitPx: number, groundY: number, len?: number): StyleGround;
}

const G = STUNT_GEOM;
const yOf = (groundY: number, unitPx: number, h: number): number => groundY - h * unitPx;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Smooth S from y0 to y1 (zero slope at both ends). */
function sCurve(x0: number, len: number, y0: number, y1: number, n = 32): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push({ x: x0 + len * u, y: y0 + (y1 - y0) * 0.5 * (1 - Math.cos(Math.PI * u)) });
  }
  return out;
}

const curve: StyleGeom = {
  length: (d) => Math.max(G.curveMin, G.curvePerUnit * Math.abs(d)),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? curve.length(h1 - h0);
    return { top: sCurve(x0, len, yOf(groundY, unitPx, h0), yOf(groundY, unitPx, h1)), gaps: [] };
  },
};

export interface JumpSolution { kx: number; ky: number; theta: number; speed: number; tx: number; ty: number; ramp: Pt[] }

/**
 * Jump math ramp, planned backward from the landing: the car touches down at (tx, ty) on a landing ramp that starts at
 * the flight's slope and eases flat onto the exit platform at the arrival height by the end of the segment. The kicker
 * angle keeps a clear arc; the kicker sets the exact speed that hits the touchdown point.
 */
export function solveJump(x0: number, len: number, h0: number, h1: number, unitPx: number, groundY: number): JumpSolution {
  const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
  const K = G.jumpKicker;
  const Lr = len * G.jumpLandFrac;
  const tx = x0 + len - Lr;
  let landH = 0.4 * unitPx;
  let theta = 0.5, kx = x0 + K, ky = y0, speed = 0, slope = 1;
  for (let it = 0; it < 40; it++) {
    const ty = y1 - landH;
    for (let i = 0; i < 6; i++) {
      kx = x0 + K; ky = y0 - K * 0.5 * Math.tan(theta);
      const dx = tx - kx, dyUp = ky - ty;
      const clear = G.jumpClear + G.jumpClearPerPx * dx;
      theta = clamp(Math.atan((dyUp + clear) / dx * 2), (G.jumpMinDeg * Math.PI) / 180, (G.jumpMaxDeg * Math.PI) / 180);
    }
    kx = x0 + K; ky = y0 - K * 0.5 * Math.tan(theta);
    speed = launchSpeed(kx, ky, theta, tx, ty);
    const vx = speed * Math.cos(theta), vy = -speed * Math.sin(theta);
    const t = (tx - kx) / vx;
    slope = (vy + G.gravity * t) / vx;
    // Damped fixed point: the ramp height that makes the touchdown tangent.
    landH = 0.5 * landH + 0.5 * Math.max(4, (slope * Lr) / 2);
  }
  const ty = y1 - landH;
  // Final speed for the converged touchdown point (exact hit; tangency is within a fraction of a degree).
  kx = x0 + K; ky = y0 - K * 0.5 * Math.tan(theta);
  speed = launchSpeed(kx, ky, theta, tx, ty);
  const ramp: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; ramp.push({ x: tx + Lr * u, y: ty + landH * (2 * u - u * u) }); }
  return { kx, ky, theta, speed, tx, ty, ramp };
}

const jump: StyleGeom = {
  length: (d) => G.jumpKicker + G.jumpGapBase + G.jumpGapPerUnit * Math.abs(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? jump.length(h1 - h0);
    const j = solveJump(x0, len, h0, h1, unitPx, groundY);
    const y0 = yOf(groundY, unitPx, h0);
    // Kicker = a parabola starting flat and ending at the launch angle (slope at the lip = tan(theta)).
    const top: Pt[] = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12; top.push({ x: x0 + G.jumpKicker * u, y: y0 - (y0 - j.ky) * u * u }); }
    top.push(...j.ramp);
    return { top, gaps: [[j.kx, j.tx]], kick: { x0, x1: j.kx, speed: j.speed } };
  },
};

const stairs: StyleGeom = {
  length: (d) => Math.max(G.mathMin.stairs, G.mathPerUnit.stairs * Math.abs(d)),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? stairs.length(h1 - h0);
    const n = Math.round(Math.abs(h1 - h0));
    if (n === 0) return { top: [{ x: x0, y: yOf(groundY, unitPx, h0) }, { x: x0 + len, y: yOf(groundY, unitPx, h0) }], gaps: [] };
    const run = len / n, sg = Math.sign(h1 - h0);
    const top: Pt[] = [{ x: x0, y: yOf(groundY, unitPx, h0) }];
    for (let i = 0; i < n; i++) {
      const x = x0 + i * run, h = h0 + sg * i;
      top.push({ x, y: yOf(groundY, unitPx, h + sg) }, { x: x + run, y: yOf(groundY, unitPx, h + sg) });
    }
    return { top, gaps: [] };
  },
};

const ramp: StyleGeom = {
  length: (d) => Math.max(G.mathMin.ramp, G.mathPerUnit.ramp * Math.abs(d)),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? ramp.length(h1 - h0);
    return { top: sCurve(x0, len, yOf(groundY, unitPx, h0), yOf(groundY, unitPx, h1), 12), gaps: [] };
  },
};

export const STYLE_GEOM: Record<StyleId, StyleGeom> = { curve, jump, stairs, ramp };
