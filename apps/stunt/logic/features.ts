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
  kick?: { x0: number; x1: number; speed: number };
  /** Hoop centers (world px) on the flight the kick produces. */
  hoops?: Pt[];
  /** Slow zone [x0, x1] with a cruise factor. */
  slow?: { x0: number; x1: number; factor: number };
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

function hillOrDip(id: 'hill' | 'dip'): FeatureGeom {
  const length = G.featureLen[id];
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const rise = (id === 'hill' ? G.hillUnits : -G.dipUnits) * unitPx;
      const lead = length * 0.08;
      return { pts: [{ x: x0, y: baseY }, ...bump(x0 + lead, x0 + length - lead, baseY, rise), { x: x0 + length, y: baseY }], gaps: [] };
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

function gapJump(): FeatureGeom {
  const length = G.featureLen.gap;
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const K = G.gapKicker, H = G.gapKickerUnits * unitPx;
      const lead = (length - K - G.gapLen - G.gapLand) / 2;
      const ka = x0 + lead, kb = ka + K, la = kb + G.gapLen;
      const lip = { x: kb, y: baseY - H };
      // Kicker curves up (quarter-pipe feel), landing slope eases back down.
      const kick: Pt[] = [];
      for (let i = 0; i <= 12; i++) { const u = i / 12; kick.push({ x: ka + K * u, y: baseY - H * u * u }); }
      const land: Pt[] = [];
      for (let i = 0; i <= 12; i++) { const u = i / 12; land.push({ x: la + G.gapLand * u, y: baseY - H * (1 - u) * (1 - u) }); }
      const th = Math.atan2(2 * H, K);
      const target = { x: la + G.gapLand * 0.35, y: baseY - H * 0.65 * 0.65 };
      const speed = Math.max(G.cruise * 0.9, launchSpeed(lip.x, lip.y, th, target.x, target.y));
      return {
        pts: [{ x: x0, y: baseY }, ...kick, ...land, { x: x0 + length, y: baseY }],
        gaps: [[kb, la]],
        kick: { x0: ka, x1: kb, speed },
      };
    },
  };
}

function hoops(): FeatureGeom {
  const length = G.featureLen.hoops;
  return {
    length,
    shape(x0, baseY, unitPx = STUNT.unitPx) {
      const K = G.hoopKicker, H = G.hoopKickerUnits * unitPx;
      const ka = x0 + length * 0.08, kb = ka + K;
      const kick: Pt[] = [];
      for (let i = 0; i <= 10; i++) { const u = i / 10; kick.push({ x: ka + K * u, y: baseY - H * u * u }); }
      const th = Math.atan2(2 * H, K);
      const v = G.hoopSpeed, vx = v * Math.cos(th), vy = -v * Math.sin(th);
      // Hoops sit on the (exact) flight, a car-height above the wheel line.
      const hoopsAt: Pt[] = [0.32, 0.6].map((f) => {
        const t = f * (2 * -vy) / G.gravity;
        return { x: kb + vx * t, y: baseY - H + vy * t + 0.5 * G.gravity * t * t - STUNT.carFitUnits * unitPx * 0.55 };
      });
      // The ramp back down from the kicker top is ground the car can land on.
      return {
        pts: [{ x: x0, y: baseY }, ...kick, { x: kb + 10, y: baseY }, { x: x0 + length, y: baseY }],
        gaps: [],
        kick: { x0: ka, x1: kb, speed: v },
        hoops: hoopsAt,
      };
    },
  };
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
  hoops: hoops(),
  snow: flat('snow'),
  water: flat('water'),
  mud: flat('mud'),
  hill: hillOrDip('hill'),
  dip: hillOrDip('dip'),
  gap: gapJump(),
  bounce: bounce(),
};
