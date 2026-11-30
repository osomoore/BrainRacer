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
  pad?: { x0: number; x1: number; vy: number };
  /** Kicker: while on [x0, x1] the car's speed is set to `speed` (the lip is at x1). */
  kick?: { x0: number; x1: number; speed: number; vx?: number; vy?: number };
  /** Several kickers (bumps). */
  kicks?: { x0: number; x1: number; speed: number; vx?: number; vy?: number }[];
  /** Hoop centers (world px) on the flight the kick produces. */
  hoops?: Pt[];
  /** Slow zone [x0, x1] with a cruise factor. */
  slow?: { x0: number; x1: number; factor: number };
  /** Sunken pool (water/mud): the ground dips to `floorY`; the art fills it to `surfaceY`. */
  pool?: { x0: number; x1: number; surfaceY: number; floorY: number; kind: 'water' | 'mud' };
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

function flat(id: FeatureId): FeatureGeom {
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
        pool: { x0: a, x1: b, surfaceY: baseY, floorY: baseY + d, kind: id },
      };
    },
  };
}

/**
 * Whoops: a chain of little planned launches. Each bump is a mini kicker whose landing ramp is shaped from the hop, so
 * the car hops, touches down tangent on the downslope and rolls into the next bump (no early hit on the next one).
 */
function bumpsAt(x0: number, baseY: number, unitPx: number): { pts: Pt[]; kicks: { x0: number; x1: number; speed: number }[]; end: number } {
  const H = G.bumpUnits * unitPx;
  const pts: Pt[] = [];
  const kicks: { x0: number; x1: number; speed: number; vx: number; vy: number }[] = [];
  let x = x0;
  for (let k = 0; k < G.bumpCount; k++) {
    const l = planLaunch(x, baseY, G.bumpKick, H, G.bumpSpeed, H * 0.5);
    pts.push(...l.pts);
    kicks.push({ x0: x, x1: l.lipX, speed: G.bumpSpeed, vx: G.bumpSpeed * Math.cos(l.theta), vy: -G.bumpSpeed * Math.sin(l.theta) });
    x = l.endX + G.bumpGap;
  }
  return { pts, kicks, end: x };
}

function bumps(): FeatureGeom {
  const lead = G.launchLead;
  const length = Math.ceil(lead + bumpsAt(0, 0, STUNT.unitPx).end + G.launchTail);
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const b = bumpsAt(x0 + lead, baseY, unitPx);
      return { pts: [{ x: x0, y: baseY }, ...b.pts, { x: x0 + length, y: baseY }], gaps: [], kicks: b.kicks };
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

function hillOrDip(id: 'hill' | 'dip'): FeatureGeom {
  const length = G.featureLen[id];
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const rise = (id === 'hill' ? G.hillUnits : -G.dipUnits) * unitPx;
      const lead = length * 0.05;
      if (id === 'hill') return { pts: [{ x: x0, y: baseY }, ...bump(x0 + lead, x0 + length - lead, baseY, rise), { x: x0 + length, y: baseY }], gaps: [] };
      // Dip: a quick plunge, then a long smooth climb out (no launch off the far rim), then a short roll-out.
      const a = x0 + lead, m = a + (length - lead) * 0.32, b = x0 + length - G.launchTail * 0.5;
      const pts: Pt[] = [{ x: x0, y: baseY }];
      for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push({ x: a + (m - a) * u, y: baseY - rise * 0.5 * (1 - Math.cos(Math.PI * u)) }); }
      for (let i = 1; i <= 16; i++) { const u = i / 16; pts.push({ x: m + (b - m) * u, y: baseY - rise * 0.5 * (1 + Math.cos(Math.PI * u)) }); }
      pts.push({ x: x0 + length, y: baseY });
      return { pts, gaps: [] };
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

function bounce(): FeatureGeom {
  const length = G.featureLen.bounce;
  return {
    length,
    shape(x0, baseY) {
      const p0 = x0 + length * G.padAt;
      return { pts: flatPts(x0, length, baseY), gaps: [], pad: { x0: p0, x1: p0 + G.padLen, vy: G.padVy } };
    },
  };
}

export const FEATURE_GEOM: Record<FeatureId, FeatureGeom> = {
  loop: loop(),
  hoops: launchFeature(G.hoopKicker, G.hoopKickerUnits, G.hoopSpeed, 0.8, false, 0, (l, _baseY, unitPx) => {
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
  dip: hillOrDip('dip'),
  gap: launchFeature(G.gapKicker, G.gapKickerUnits, G.cruise * 1.08, 0.8, true),
  bounce: bounce(),
};
