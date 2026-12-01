/**
 * (Every math transition is a jumped gap: `curve`/`stairs`/`ramp` remain only as the live-ramp fallback and legacy looks.)
 * Ramp styles for the MATH segment (start height -> arrival height). Pure ground shapes; the run sim (logic/run.ts)
 * drives the car over them. `curve` = smooth S-ramp; `jump` = curved kicker, a gap, and the exit platform at the
 * arrival height, with the kicker setting the exact speed that lands the car on that platform.
 * `booster` = speed strip + launch off a steep ramp over a gap; `bouncer` = bounce pad onto a ledge (down or flat deltas fall back
 * to `jump`); `cannon` = the car rolls into a cannon and is fired in a high arc across a chasm (big climbs). `stairs` / `ramp` / `gatejump` are legacy looks kept for dev scenes (`gatejump` = `curve`).
 */
import { STUNT, STUNT_GEOM } from '../config';
import type { Pt, StyleId } from '../core/types';
import { launchSpeed } from './features';

export interface MathSpan { x0: number; x1: number; h0: number; h1: number; unitPx: number; groundY: number }

export interface StyleGround {
  top: Pt[];
  gaps: [number, number][];
  /** Kicker zone: the car's speed is set to `speed` on [x0, x1]. */
  kick?: { x0: number; x1: number; speed: number; vx?: number; vy?: number };
  /** Bounce pad (booster-free launch): the car leaves the pad at x0 with (vx, -vy). y = ground at the pad. */
  pad?: { x0: number; x1: number; y: number; vy: number; vx: number };
  /** Booster strips. */
  boosts?: { x0: number; x1: number; speed: number }[];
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

export interface JumpOptions {
  kicker?: number;
  landFrac?: number;
}

/**
 * Jump math ramp, planned backward from the landing: the car touches down at (tx, ty) on a landing ramp that starts at
 * the flight's slope and eases flat onto the exit platform at the arrival height by the end of the segment. The kicker
 * angle keeps a clear arc; the kicker sets the exact speed that hits the touchdown point.
 */
export function solveJump(x0: number, len: number, h0: number, h1: number, unitPx: number, groundY: number, opt: JumpOptions = {}): JumpSolution {
  const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
  const K = opt.kicker ?? G.jumpKicker;
  const Lr = len * (opt.landFrac ?? G.jumpLandFrac);
  const tx = x0 + len - Lr;
  let landH = 0.4 * unitPx;
  let theta = 0.5, kx = x0 + K, ky = y0, speed = 0, slope = 1;
  const minT = (G.jumpMinDeg * Math.PI) / 180, maxT = (G.jumpMaxDeg * Math.PI) / 180;
  for (let it = 0; it < 40; it++) {
    const ty = y1 - landH;
    for (let i = 0; i < 6; i++) {
      kx = x0 + K; ky = y0 - K * 0.5 * Math.tan(theta);
      const dx = tx - kx, dyUp = ky - ty;
      const clear = G.jumpClear + G.jumpClearPerPx * dx;
      theta = clamp(Math.atan((dyUp + clear) / dx * 2), minT, maxT);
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
  kx = x0 + K; ky = y0 - K * 0.5 * Math.tan(theta);
  speed = launchSpeed(kx, ky, theta, tx, ty);
  const ramp: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; ramp.push({ x: tx + Lr * u, y: ty + landH * (2 * u - u * u) }); }
  return { kx, ky, theta, speed, tx, ty, ramp };
}

/** Kicker ground from (x0, y0) to the lip: a parabola that starts flat and ends at the launch ramp slope. */
function kickerPts(x0: number, K: number, y0: number, ky: number): Pt[] {
  const top: Pt[] = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12; top.push({ x: x0 + K * u, y: y0 - (y0 - ky) * u * u }); }
  return top;
}

const jump: StyleGeom = {
  length: (d) => G.jumpKicker + G.jumpGapBase + G.jumpGapPerUnit * Math.abs(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    const len = fixed ?? jump.length(h1 - h0);
    // Big drops land steeply: the touchdown ramp keeps a bounded length instead of growing with the gap.
    const j = solveJump(x0, len, h0, h1, unitPx, groundY, { landFrac: Math.min(G.jumpLandFrac, G.jumpLandMaxPx / len) });
    const y0 = yOf(groundY, unitPx, h0);
    const top = kickerPts(x0, G.jumpKicker, y0, j.ky);
    top.push(...j.ramp);
    return { top, gaps: [[j.kx, j.tx]], kick: { x0, x1: j.kx, speed: j.speed, vx: j.speed * Math.cos(j.theta), vy: -j.speed * Math.sin(j.theta) } };
  },
};

/**
 * Booster (up): a speed strip on the flat, then a steep smooth ramp the car rides up; at the crest (just below the ledge
 * height) it pops off with an exact launch, gets a little air and touches down tangent on a landing ramp that eases
 * onto the ledge. The ramp length grows with the change (bigger change = longer, faster climb).
 */
const booster: StyleGeom = {
  length: (d) => d > 0 ? Math.ceil(planBooster(0, 0, d, STUNT.unitPx, 0).end) + 30 : jump.length(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    if (h1 <= h0) return jump.ground(x0, h0, h1, unitPx, groundY, fixed);
    const p = planBooster(x0, h0, h1, unitPx, groundY);
    const y1 = yOf(groundY, unitPx, h1);
    if (fixed !== undefined && x0 + fixed > p.end) p.top.push({ x: x0 + fixed, y: y1 });
    return p;
  },
};

function planBooster(x0: number, h0: number, h1: number, unitPx: number, groundY: number): StyleGround & { end: number } {
  {
    const d = h1 - h0;
    const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
    const xs = x0 + G.boostLead, xk = xs + G.boostStrip;
    const Lramp = G.boostRamp + G.boostPerUnit * d;
    const ky = y1 + G.boostCrestUnits * unitPx;
    const kx = xk + Lramp;
    // Steep ramp: eases in from flat over `a` px, then straight to the crest.
    const a = Lramp * 0.3;
    const m = (y0 - ky) / (Lramp - a / 2);
    const ramp: Pt[] = [];
    for (let i = 1; i <= 8; i++) { const u = (i / 8) * a; ramp.push({ x: xk + u, y: y0 - (m * u * u) / (2 * a) }); }
    ramp.push({ x: kx, y: ky });
    // Launch: steeper than the ramp (a pop), landing tangent at slope `boostLandSlope` on a ramp that eases onto the ledge.
    const tanT = Math.max(m + Math.tan(G.boostPop), G.boostMinTan);
    const theta = Math.atan(tanT);
    const landH = (G.boostLandSlope * G.boostLandLen) / 2;
    const ty = y1 - landH;
    const dx = (2 * (ky - ty)) / (tanT - G.boostLandSlope);
    const tx = kx + dx;
    const speed = launchSpeed(kx, ky, theta, tx, ty);
    const vx = speed * Math.cos(theta), vy = -speed * Math.sin(theta);
    const land: Pt[] = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; land.push({ x: tx + G.boostLandLen * u, y: ty + landH * (2 * u - u * u) }); }
    const top: Pt[] = [{ x: x0, y: y0 }, { x: xk, y: y0 }, ...ramp, ...land];
    return {
      end: tx + G.boostLandLen, top, gaps: [[kx, tx]],
      kick: { x0: kx - 40, x1: kx, speed, vx, vy },
      boosts: [{ x0: xs, x1: xk, speed: Math.max(speed, G.cruise * G.boostSpeedFactor) }],
    };
  }
}

interface BouncerPlan { padX0: number; padX1: number; vy: number; vx: number; tx: number; ty: number; ramp: Pt[]; end: number }

interface PadParams { lead: number; len: number; vx: number; landUnits: number; apexUnits: number }
const BOUNCER: PadParams = { lead: G.bouncerLead, len: G.padLen, vx: G.bouncerVx, landUnits: G.bouncerLandUnits, apexUnits: G.bouncerApexUnits };
/** Cannon launch for a climb of `d` units: fixed up to `cannonBigFrom`, then a higher, faster arc per extra unit. */
function cannonParams(d: number): PadParams {
  const extra = Math.max(0, d - G.cannonBigFrom);
  return { lead: G.cannonLead, len: G.cannonLen, vx: G.cannonVx + G.cannonVxPerUnit * extra, landUnits: G.cannonLandUnits,
    apexUnits: G.cannonApexUnits + G.cannonApexPerUnit * extra };
}

function planBouncer(x0: number, h0: number, h1: number, unitPx: number, groundY: number, pp: PadParams = BOUNCER): BouncerPlan {
  const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
  const g = G.gravity;
  const padX0 = x0 + pp.lead, padX1 = padX0 + pp.len;
  const vx = G.cruise * pp.vx;
  const landH = pp.landUnits * unitPx, apex = pp.apexUnits * unitPx;
  const ty = y1 - landH;
  const vy = Math.sqrt(2 * g * ((y0 - ty) + apex));
  const t = vy / g + Math.sqrt((2 * apex) / g);
  const tx = padX0 + vx * t;
  const slope = (g * Math.sqrt((2 * apex) / g)) / vx;
  const Lr = (2 * landH) / Math.max(0.2, slope);
  const ramp: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; ramp.push({ x: tx + Lr * u, y: ty + landH * (2 * u - u * u) }); }
  return { padX0, padX1, vy, vx, tx, ty, ramp, end: tx + Lr };
}

/** Bouncer (up): a bounce pad throws the car over a pit onto the higher ledge; the launch is solved to land there. */
const bouncer: StyleGeom = {
  length: (d) => d > 0 ? Math.ceil(planBouncer(0, 0, d, STUNT.unitPx, 0).end + 60) : jump.length(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    if (h1 <= h0) return jump.ground(x0, h0, h1, unitPx, groundY, fixed);
    const len = fixed ?? bouncer.length(h1 - h0);
    const p = planBouncer(x0, h0, h1, unitPx, groundY);
    const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
    const pitX = p.padX1 + 40;
    const top: Pt[] = [{ x: x0, y: y0 }, { x: pitX, y: y0 }, ...p.ramp];
    if (x0 + len > p.end) top.push({ x: x0 + len, y: y1 });
    return { top, gaps: [[pitX, p.tx]], pad: { x0: p.padX0, x1: p.padX1, y: y0, vy: p.vy, vx: p.vx } };
  },
};

/** Cannon (up, big climbs): the car rolls into the cannon on the low side and is fired in a high arc across the chasm. */
const cannon: StyleGeom = {
  length: (d) => d > 0 ? Math.ceil(planBouncer(0, 0, d, STUNT.unitPx, 0, cannonParams(d)).end + 60) : jump.length(d),
  ground(x0, h0, h1, unitPx, groundY, fixed) {
    if (h1 <= h0) return jump.ground(x0, h0, h1, unitPx, groundY, fixed);
    const len = fixed ?? cannon.length(h1 - h0);
    const p = planBouncer(x0, h0, h1, unitPx, groundY, cannonParams(h1 - h0));
    const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
    const pitX = p.padX1 + 40;
    const top: Pt[] = [{ x: x0, y: y0 }, { x: pitX, y: y0 }, ...p.ramp];
    if (x0 + len > p.end) top.push({ x: x0 + len, y: y1 });
    return { top, gaps: [[pitX, p.tx]], pad: { x0: p.padX0, x1: p.padX1, y: y0, vy: p.vy, vx: p.vx } };
  },
};

/** Entry cannon (independent panels, big rises from the previous landing): the cannon shape with a compact, lower arc to fit the pane. */
const ENTRY_CANNON: PadParams = { lead: G.entryCannonLead, len: G.cannonLen, vx: G.entryCannonVx, landUnits: G.cannonLandUnits, apexUnits: G.entryCannonApexUnits };
export const entryCannon = {
  length: (d: number): number => Math.ceil(planBouncer(0, 0, d, STUNT.unitPx, 0, ENTRY_CANNON).end + 40),
  ground(x0: number, h0: number, h1: number, unitPx: number, groundY: number, len: number): ReturnType<StyleGeom['ground']> {
    const p = planBouncer(x0, h0, h1, unitPx, groundY, ENTRY_CANNON);
    const y0 = yOf(groundY, unitPx, h0), y1 = yOf(groundY, unitPx, h1);
    const top: Pt[] = [{ x: x0, y: y0 }, { x: p.padX1 + 40, y: y0 }, ...p.ramp];
    if (x0 + len > p.end) top.push({ x: x0 + len, y: y1 });
    return { top, gaps: [[p.padX1 + 40, p.tx]], pad: { x0: p.padX0, x1: p.padX1, y: y0, vy: p.vy, vx: p.vx } };
  },
};

// ---------------------------------------------------------------- the gate jump (end of every panel)

export interface GateShape {
  /** Kicker length, lip-to-gate-middle distance (px). */
  K: number; d1: number;
  /** Flight from the lip (dx from the lip): y = ky + b dx + a dx^2, y-down relative to the arrival ground; vx, vy at the lip. */
  ky: number; b: number; a: number; vx: number; vy: number; speed: number;
  /** dx (from the kicker start) of the lip, the wall's left face, the gate middle and the wall's far face (hand-over plane). */
  lipDx: number; wallDx: number; midDx: number; planeDx: number;
  /** dx (from the kicker start) where the flight touches down at the next panel's entry height. */
  landDx: number;
  /** State at the hand-over plane: y relative to the arrival ground (y-down), velocity (px/s). */
  planeY: number; planeVx: number; planeVy: number;
}

const gateCache = new Map<number, GateShape>();

/**
 * Fit a parabola through the lip, the centre of the opening (allowing room for the car above its wheels),
 * and touchdown at the arrival height. The opening bisects the flight span.
 */
export function gateShape(unitPx: number): GateShape {
  const hit = gateCache.get(unitPx);
  if (hit) return hit;
  const K = G.gjKicker, ky = G.gjDip * unitPx, clearance = G.gjClear * unitPx;
  const aMin = G.gravity / (2 * G.gjVxMax * G.gjVxMax);
  const arc = clearance + ky / 2;
  const d1 = Math.min(G.gjAir, Math.sqrt(arc / aMin));
  const a = arc / (d1 * d1);
  const b = -2 * a * d1 - ky / (2 * d1);
  const vx = Math.sqrt(G.gravity / (2 * a));
  const vy = vx * b;
  const planeD = d1 + G.wallThick / 2;
  const y = (dx: number): number => ky + b * dx + a * dx * dx;
  const shape: GateShape = {
    K, d1, ky, b, a, vx, vy, speed: vx * Math.sqrt(1 + b * b),
    lipDx: K, wallDx: K + d1 - G.wallThick / 2, midDx: K + d1, planeDx: K + planeD,
    landDx: K + 2 * d1,
    planeY: y(planeD), planeVx: vx, planeVy: vx * (b + 2 * a * planeD),
  };
  gateCache.set(unitPx, shape);
  return shape;
}

/** Touchdown at the entry height, tangent to the flight, then a smooth return to the flat. */
export function gateLanding(landX: number, baseY: number, gs: GateShape): Pt[] {
  const slope = gs.b + 2 * gs.a * (gs.landDx - gs.lipDx);
  const pts: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, dx = G.gjSettle * u;
    pts.push({ x: landX + dx, y: baseY + slope * dx * (1 - u) ** 2 });
  }
  return pts;
}

/** Roll off the crest into an upturned lip, then fly across the chasm to the far hill. */
export function gateGround(x0: number, baseY: number, unitPx: number, landingY = baseY): { pts: Pt[]; plane: number; gap: [number, number] } {
  const gs = gateShape(unitPx);
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    // Hermite curve: flat at the crest and aligned with the launch velocity at the lip.
    const dip = gs.ky * u * u * (3 - 2 * u);
    const lip = gs.b * gs.K * u * u * (u - 1);
    pts.push({ x: x0 + gs.K * u, y: baseY + dip + lip });
  }
  const landX = x0 + gs.landDx;
  pts.push(...gateLanding(landX, landingY, gs));
  return { pts, plane: x0 + gs.planeDx, gap: [x0 + gs.lipDx, landX] };
}

/** Legacy alias: the old gate-jump bowl style is now the curve (the end gate jump is part of every panel). */
const gatejump: StyleGeom = curve;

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

export const STYLE_GEOM: Record<StyleId, StyleGeom> = { curve, jump, booster, bouncer, cannon, gatejump, stairs, ramp };
