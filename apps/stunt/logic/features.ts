/**
 * Stunt feature geometry (math-neutral). `offset(u)` is the car's displacement from the flat baseline, where
 * u in [0,1] is the fraction of the PATH driven (by arc length), and the baseline advances `length * u` px:
 *   car.x = seg.x0 + u * length + dx,   car.y(px, down) = baselineY - dyUp,   car.rotation = angle.
 * Angles use the Phaser convention (y down): pitching up is NEGATIVE, so a loop goes 0 -> -2π.
 * The loop is a real loop-the-loop: the car drives on the INSIDE of the ring, so it is upside down at the top and
 * its wheels point up at the track (away from the circle's centre).
 */
import { STUNT_GEOM } from '../config';
import type { FeatureId } from '../core/types';

export interface FeatureOffset { dx: number; dyUp: number; angle: number }

export interface FeatureGeom {
  /** Horizontal length of the segment (px). */
  length: number;
  /** Distance the car actually drives (px); >= length for the loop. Drive time = pathLength / (speed * factor). */
  pathLength: number;
  /** Speed factor on top of STUNT_GEOM.speed. */
  speed: number;
  offset(u: number): FeatureOffset;
  airborne(u: number): boolean;
}

const clamp01 = (u: number): number => Math.min(1, Math.max(0, u));
const flat: FeatureOffset = { dx: 0, dyUp: 0, angle: 0 };

function bobFeature(id: FeatureId): FeatureGeom {
  const length = STUNT_GEOM.featureLen[id];
  const bob = STUNT_GEOM.featureBob[id];
  return {
    length, pathLength: length, speed: STUNT_GEOM.featureSpeed[id],
    offset(u) {
      if (bob === 0) return flat;
      const s = Math.sin(Math.PI * clamp01(u));
      return { dx: 0, dyUp: bob * s * s, angle: 0 };
    },
    airborne: () => false,
  };
}

function loopFeature(): FeatureGeom {
  const id: FeatureId = 'loop';
  const length = STUNT_GEOM.featureLen[id];
  const R = STUNT_GEOM.loopRadius;
  const a = length / 2; // x of the circle's centre, from the segment start
  const ring = 2 * Math.PI * R;
  const pathLength = length + ring;
  return {
    length, pathLength, speed: STUNT_GEOM.featureSpeed[id],
    offset(u) {
      u = clamp01(u);
      const s = u * pathLength;
      let x: number;
      let y = 0;
      let angle = 0;
      if (s < a) x = s;
      else if (s < a + ring) {
        const phi = (s - a) / R;
        x = a + R * Math.sin(phi);
        y = R * (1 - Math.cos(phi));
        angle = -phi;
      } else { x = s - ring; angle = -2 * Math.PI; }
      if (u >= 1) { x = length; y = 0; angle = -2 * Math.PI; }
      return { dx: x - u * length, dyUp: y, angle };
    },
    airborne: () => false,
  };
}

function hoopsFeature(): FeatureGeom {
  const id: FeatureId = 'hoops';
  const length = STUNT_GEOM.featureLen[id];
  const H = STUNT_GEOM.hoopHop;
  const u0 = 0.1;
  const span = 1 - 2 * u0;
  return {
    length, pathLength: length, speed: STUNT_GEOM.featureSpeed[id],
    offset(u) {
      u = clamp01(u);
      if (u <= u0 || u >= 1 - u0) return flat;
      const w = (u - u0) / span;
      const s = Math.sin(Math.PI * w);
      const slope = (H * Math.PI * Math.sin(2 * Math.PI * w)) / (span * length); // d(dyUp)/dx
      return { dx: 0, dyUp: H * s * s, angle: -Math.atan(slope) };
    },
    airborne: (u) => u > u0 && u < 1 - u0,
  };
}

export const FEATURE_GEOM: Record<FeatureId, FeatureGeom> = {
  loop: loopFeature(),
  hoops: hoopsFeature(),
  snow: bobFeature('snow'),
  water: bobFeature('water'),
  mud: bobFeature('mud'),
};
