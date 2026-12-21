import { FRAME_STEPS } from '../../../shared/horse-renderer/horseAssets';
import { CYCLES_PER_SECOND, GAITS, liftForGait } from '../../../shared/horse-renderer/poses';

export interface RidePose { phase: number; frame: number; lift: number; gait: number }

const HYSTERESIS = 14;
const gaitMargin = (boundary: number): number => Math.min(HYSTERESIS, boundary / 2);

/** Advance a baked gait from realized world motion, keeping threshold changes from flickering. */
export function advanceRidePose(pose: RidePose, vx: number, vy: number, heading: number,
  thresholds: readonly [number, number, number], dt: number): void {
  const speed = Math.hypot(vx, vy);
  const [walk, trot, gallop] = thresholds;
  const boundaries = [walk, trot, gallop] as const;
  while (pose.gait < 3 && speed >= boundaries[pose.gait] + gaitMargin(boundaries[pose.gait])) pose.gait++;
  while (pose.gait > 0 && speed < boundaries[pose.gait - 1] - gaitMargin(boundaries[pose.gait - 1])) pose.gait--;

  const gait = GAITS[pose.gait];
  const forward = vx * Math.cos(heading) + vy * Math.sin(heading);
  const direction = forward < -0.5 ? -1 : 1;
  // Keep the baked gait's natural rhythm while letting faster motion within that gait
  // produce a modestly quicker stride. The bounds prevent slow walking from crawling.
  const nominalSpeed = pose.gait === 0 ? 1 : pose.gait === 1
    ? (walk + trot) / 2 : pose.gait === 2 ? (trot + gallop) / 2 : gallop * 1.5;
  const speedFactor = pose.gait === 0 ? 1 : Math.max(0.85, Math.min(1.2, speed / nominalSpeed));
  const cadence = CYCLES_PER_SECOND[gait] * speedFactor;
  pose.phase = (pose.phase + dt * cadence * direction) % 1;
  if (pose.phase < 0) pose.phase += 1;
  pose.frame = pose.gait * FRAME_STEPS + Math.floor(pose.phase * FRAME_STEPS);
  pose.lift = liftForGait(gait, pose.phase);
}
