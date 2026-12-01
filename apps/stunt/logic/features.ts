/**
 * Stunt features: math-neutral pieces of track in the middle of a panel. Each one is a ground PROFILE (it always
 * starts and ends at the panel's start height) plus optional extras the run sim reacts to: a loop to drive around,
 * a bounce pad, a kicker that sets the car's speed (so a jump always clears its gap), or a slow zone.
 * The car's motion is not scripted here: logic/run.ts simulates it on this ground. Pure.
 * World px, y down; `baseY` = the world y of the panel's start height.
 */
import { STUNT, STUNT_GEOM } from '../config';
import type { FeatureId, Pt } from '../core/types';

export interface FeatureShape {
  /** Ground top, left to right, from (x0, baseY) to (x0 + length, baseY). */
  pts: Pt[];
  /** x ranges with no ground (the car flies over them). */
  gaps: [number, number][];
  /** Loop: bottom point x and radius; the car drives around the inside once. */
  loop?: { x: number; r: number };
  /** Bounce pad x range and launch speed up (px/s). */
  pad?: { x0: number; x1: number; vy: number; vx: number };
  /** Kicker: while on [x0, x1] the car's speed is set to `speed` (the lip is at x1). */
  kick?: { x0: number; x1: number; speed: number; vx?: number; vy?: number };
  /** A feature with multiple kicker zones. */
  kicks?: { x0: number; x1: number; speed: number; vx?: number; vy?: number }[];
  /** Hoop centers (world px) on the flight the kick produces. */
  hoops?: Pt[];
  /** Slow zone [x0, x1] with a cruise factor. */
  slow?: { x0: number; x1: number; factor: number };
  /** Sunken pool (water/mud): the ground dips to `floorY`; the art fills it to `surfaceY`. */
  pool?: { x0: number; x1: number; surfaceY: number; floorY: number; kind: 'water' | 'mud'; entryX: number };
  /** Flip ramp: takeoff lip and touchdown x (the car does one backflip between them). */
  flip?: { lipX: number; landX: number };
  /** Wire: pit edges (cable anchors, at ground height) at x0 / x1, sag depth (px), anchor points postL / postR (= the edges at baseY). */
  wire?: { x0: number; x1: number; baseY: number; depth: number; postL: Pt; postR: Pt };
}

export interface FeatureGeom {
  length: number;
  shape(x0: number, baseY: number, unitPx?: number): FeatureShape;
}

const G = STUNT_GEOM;
const flatPts = (x0: number, len: number, y: number): Pt[] => [{ x: x0, y }, { x: x0 + len, y }];

/** Smooth cosine bump of `rise` px (negative = dip) over [a, b]. */
function bump(a: number, b: number, y: number, rise: number, n = 28): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push({ x: a + (b - a) * u, y: y - rise * 0.5 * (1 - Math.cos(2 * Math.PI * u)) });
  }
  return out;
}

function flat(id: 'snow'): FeatureGeom {
  const length = G.featureLen[id];
  return {
    length,
    shape(x0, baseY) {
      const factor = G.drag[id];
      return { pts: flatPts(x0, length, baseY), gaps: [], slow: factor ? { x0: x0 + length * 0.12, x1: x0 + length * 0.88, factor } : undefined };
    },
  };
}

/** Water / mud: a sunken pool in the track. The car drives along the floor, half under the surface, slowed. */
function pool(id: 'water' | 'mud'): FeatureGeom {
  const length = G.featureLen[id];
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const d = G.poolUnits * unitPx, lead = length * 0.06;
      // Short drop in, long gentle climb out (so the car does not pop off the far rim).
      const a = x0 + lead, b = x0 + length - lead - G.poolExit * 0.4;
      const edge = (from: number, dir: 1 | -1, e: number): Pt[] => Array.from({ length: 9 }, (_, i) => {
        const u = i / 8;
        return { x: from + dir * e * u, y: baseY + d * 0.5 * (1 - Math.cos(Math.PI * u)) };
      });
      const pts = [{ x: x0, y: baseY }, ...edge(a, 1, G.poolEdge), ...edge(b, -1, G.poolExit).reverse(), { x: x0 + length, y: baseY }];
      return {
        pts, gaps: [],
        slow: { x0: a, x1: b, factor: G.drag[id] ?? 1 },
        pool: { x0: a, x1: b, surfaceY: baseY, floorY: baseY + d, kind: id, entryX: a + G.poolEdge * G.splashEntryFrac },
      };
    },
  };
}

/**
 * A planned launch: a curved kicker from (x0, baseY) up H px over K px, the car leaving the lip at exactly `speed`
 * (the kick zone sets it), and the ground AFTER the lip shaped from that flight: a straight chord from the lip to a
 * landing point on the arc `landH` px above the base (the chord lies under the arc, which curves down), then a landing
 * ramp that starts at the arc's slope and eases to flat at the base. Real air, then a tangent touchdown: no slam,
 * no bounce, no long run-out. With `gap`, there is no ground under the flight (a pit) and the ramp starts at a ledge.
 */
export interface Launch { pts: Pt[]; lipX: number; lipY: number; landX: number; endX: number; theta: number; speed: number; gap?: [number, number] }

/**
 * Ground that follows the flight a little below it for the last `approachLen` px before touchdown (fading to the arc at
 * the touchdown point), so a car that arrives a few px early or late still meets tangent ground, not a kink.
 * Returns the points from the start of the approach to just before the touchdown point.
 */
export function approachPts(lipX: number, lipY: number, vx: number, vy: number, landX: number, g = G.gravity): Pt[] {
  const slope = Math.max(0.05, (vy + g * ((landX - lipX) / vx)) / vx);
  const len = Math.min(G.approachLen, (landX - lipX) * 0.5, G.approachRise / slope);
  const pts: Pt[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const f = i / n; // 0 at the start of the approach, 1 at touchdown
    const x = landX - len * (1 - f);
    const t = (x - lipX) / vx;
    pts.push({ x, y: lipY + vy * t + 0.5 * g * t * t + G.approachDrop * (1 - f) });
  }
  return pts;
}

export function planLaunch(x0: number, baseY: number, K: number, H: number, speed: number, landH: number, gap = false, g = G.gravity, pop = 0): Launch {
  const kick: Pt[] = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14; kick.push({ x: x0 + K * u, y: baseY - H * u * u }); }
  const lipX = x0 + K, lipY = baseY - H;
  // The car leaves the lip `pop` rad steeper than the ramp slope (an exact launch, like a pad's spring).
  const theta = Math.atan2(2 * H, K) + pop;
  const vx = speed * Math.cos(theta), vy = -speed * Math.sin(theta);
  // Descending time when the arc is landH above the base: lipY + vy t + g t^2 / 2 = baseY - landH.
  const c = lipY - (baseY - landH);
  const tL = (-vy + Math.sqrt(vy * vy - 2 * g * c)) / g;
  const landX = lipX + vx * tL, landY = baseY - landH;
  const slope = (vy + g * tL) / vx; // y-down slope of the arc at touchdown (> 0)
  const Lr = (2 * landH) / Math.max(0.2, slope);
  const ramp: Pt[] = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; ramp.push({ x: landX + Lr * u, y: landY + landH * (2 * u - u * u) }); }
  const approach = gap ? [] : approachPts(lipX, lipY, vx, vy, landX, g);
  return { pts: [...kick, ...approach, ...ramp], lipX, lipY, landX, endX: landX + Lr, theta, speed, gap: gap ? [lipX, landX] : undefined };
}

/** Feature built around one planned launch; its length is fixed from the config (lead + launch + tail). */
function launchFeature(K: number, Hunits: number, speed: number, landFrac: number, gap: boolean, pop = 0, extra?: (l: Launch, baseY: number, unitPx: number) => Partial<FeatureShape>): FeatureGeom {
  const lead = G.launchLead, tail = G.launchTail;
  const probe = planLaunch(0, 0, K, Hunits * STUNT.unitPx, speed, Hunits * STUNT.unitPx * landFrac, gap, G.gravity, pop);
  const length = Math.ceil(lead + probe.endX + tail);
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const H = Hunits * unitPx;
      const l = planLaunch(x0 + lead, baseY, K, H, speed, H * landFrac, gap, G.gravity, pop);
      const more = extra?.(l, baseY, unitPx) ?? {};
      return {
        pts: [{ x: x0, y: baseY }, ...l.pts, { x: x0 + length, y: baseY }],
        gaps: l.gap ? [l.gap] : [],
        kick: { x0: x0 + lead, x1: l.lipX, speed, vx: speed * Math.cos(l.theta), vy: -speed * Math.sin(l.theta) },
        ...more,
      };
    },
  };
}

/** Two mogul jumps with room to settle on the ground before the second launch. */
function bumps(): FeatureGeom {
  const hop = launchFeature(G.bumpKick, G.bumpUnits, G.bumpSpeed, G.bumpLandFrac, false);
  const spacing = hop.length + G.bumpGap;
  return {
    length: spacing + hop.length,
    shape(x0, baseY, unitPx) {
      const first = hop.shape(x0, baseY, unitPx);
      const second = hop.shape(x0 + spacing, baseY, unitPx);
      return { pts: [...first.pts, ...second.pts], gaps: [], kicks: [first.kick!, second.kick!] };
    },
  };
}

function dip(): FeatureGeom {
  const length = G.featureLen.dip;
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      return { pts: bump(x0, x0 + length, baseY, -G.dipUnits * unitPx), gaps: [] };
    },
  };
}

/** Ballistic speed needed to fly from (kx,ky) at angle th (rad, up) to (tx,ty). y down. */
export function launchSpeed(kx: number, ky: number, th: number, tx: number, ty: number, g = G.gravity): number {
  const dx = tx - kx, dyUp = ky - ty;
  const c = Math.cos(th);
  const den = 2 * c * c * (dx * Math.tan(th) - dyUp);
  return den > 0 ? Math.sqrt((g * dx * dx) / den) : Infinity;
}

function loop(): FeatureGeom {
  const length = G.featureLen.loop;
  return {
    length,
    shape(x0, baseY) {
      return { pts: flatPts(x0, length, baseY), gaps: [], loop: { x: x0 + length * G.loopAt, r: G.loopRadius } };
    },
  };
}

/**
 * Bounce pad: the pad springs the car up at (trickPadVx, -padVy) from its first x; the ground after the pad is shaped
 * from that flight exactly like a planned launch (approach under the arc, then a touchdown ramp easing to flat), so a
 * big bounce lands tangent, not as a hard slam.
 */
function bounce(): FeatureGeom {
  const lead = G.bounceLead, tail = G.launchTail;
  const plan = (p0: number, baseY: number, unitPx: number) => {
    const vx = G.trickPadVx, vy = -G.padVy, landH = G.padLandUnits * unitPx;
    const tL = (-vy + Math.sqrt(vy * vy - 2 * G.gravity * landH)) / G.gravity; // arc back down to landH above the base
    const landX = p0 + vx * tL, landY = baseY - landH;
    const slope = (vy + G.gravity * tL) / vx;
    const Lr = (2 * landH) / Math.max(0.2, slope);
    const ramp: Pt[] = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; ramp.push({ x: landX + Lr * u, y: landY + landH * (2 * u - u * u) }); }
    return { pts: [...approachPts(p0, baseY, vx, vy, landX), ...ramp], endX: landX + Lr };
  };
  const length = Math.ceil(lead + (plan(0, 0, STUNT.unitPx).endX) + tail);
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const p0 = x0 + lead;
      const { pts } = plan(p0, baseY, unitPx);
      return {
        pts: [{ x: x0, y: baseY }, { x: p0, y: baseY }, ...pts, { x: x0 + length, y: baseY }], gaps: [],
        pad: { x0: p0, x1: p0 + G.padLen * 0.3, vy: G.padVy, vx: G.trickPadVx },
      };
    },
  };
}

/** Wire dip profile: 0 at the posts, 1 at mid-span, smooth (zero slope at both ends). u = 0..1 along the span. */
export const wireDip = (u: number): number => 0.5 * (1 - Math.cos(2 * Math.PI * Math.min(1, Math.max(0, u))));

/** Wire: the ground stops at a pit edge and resumes at the far edge; a cable is anchored at ground height on both edges and the car rides it (the path IS the sagging cable, deepest mid-span, straight again behind the car). */
function wire(): FeatureGeom {
  const length = G.featureLen.wire;
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const a = x0 + G.wireLead, b = x0 + length - G.wireLead, depth = G.wireDepthUnits * unitPx;
      const dipPts = Array.from({ length: 41 }, (_, i) => ({ x: a + ((b - a) * i) / 40, y: baseY + depth * wireDip(i / 40) }));
      return {
        pts: [{ x: x0, y: baseY }, ...dipPts, { x: x0 + length, y: baseY }], gaps: [],
        wire: { x0: a, x1: b, baseY, depth, postL: { x: a, y: baseY }, postR: { x: b, y: baseY } },
      };
    },
  };
}

export const FEATURE_GEOM: Record<FeatureId, FeatureGeom> = {
  loop: loop(),
  hoops: launchFeature(G.hoopKicker, G.hoopKickerUnits, G.hoopSpeed, 0.8, false, G.hoopPop, (l, _baseY, unitPx) => {
    // Hoops on the exact flight, a car-height above the wheel line.
    const vx = l.speed * Math.cos(l.theta), vy = -l.speed * Math.sin(l.theta);
    return { hoops: [0.3, 0.62].map((f) => {
      const t = f * ((2 * -vy) / G.gravity);
      return { x: l.lipX + vx * t, y: l.lipY + vy * t + 0.5 * G.gravity * t * t - STUNT.carFitUnits * unitPx * 0.55 };
    }) };
  }),
  snow: flat('snow'),
  water: pool('water'),
  mud: pool('mud'),
  bumps: bumps(),
  kicker: launchFeature(G.kickLen, G.kickUnits, G.kickSpeed, 0.8, false, G.kickPop),
  hill: launchFeature(G.hillKick, G.hillUnits, G.hillSpeed, 0.8, false, G.hillPop),
  dip: dip(),
  gap: launchFeature(G.gapKicker, G.gapKickerUnits, G.gapSpeed, 0.8, true),
  bounce: bounce(),
  flip: launchFeature(G.flipKick, G.flipUnits, G.flipSpeed, 0.8, false, G.flipPop, (l) => ({ flip: { lipX: l.lipX, landX: l.landX } })),
  wire: wire(),
};
