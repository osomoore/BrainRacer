import { FRAME_STEPS } from '../../../shared/horse-renderer/horseAssets';
import { CYCLES_PER_SECOND, GAITS, liftForGait } from '../../../shared/horse-renderer/poses';

export interface RidePose { phase: number; frame: number; lift: number; gait: number }

const HYSTERESIS = 14;

/** Advance a baked gait from realized world motion, keeping threshold changes from flickering. */
export function advanceRidePose(pose: RidePose, vx: number, vy: number, heading: number,
  thresholds: readonly [number, number, number], dt: number): void {
  const speed = Math.hypot(vx, vy);
  const [walk, trot, gallop] = thresholds;
  const boundaries = [walk, trot, gallop] as const;
  while (pose.gait < 3 && speed >= boundaries[pose.gait] + HYSTERESIS) pose.gait++;
  while (pose.gait > 0 && speed < boundaries[pose.gait - 1] - HYSTERESIS) pose.gait--;

  const gait = GAITS[pose.gait];
  const forward = vx * Math.cos(heading) + vy * Math.sin(heading);
  const direction = forward < -0.5 ? -1 : 1;
  // A shared distance based cadence stays in step when speed crosses a baked pose range.
  const cadence = Math.min(CYCLES_PER_SECOND.gallop, CYCLES_PER_SECOND.gallop * speed / gallop);
  pose.phase = (pose.phase + dt * cadence * direction) % 1;
  if (pose.phase < 0) pose.phase += 1;
  pose.frame = pose.gait * FRAME_STEPS + Math.floor(pose.phase * FRAME_STEPS);
  pose.lift = liftForGait(gait, pose.phase);
}
