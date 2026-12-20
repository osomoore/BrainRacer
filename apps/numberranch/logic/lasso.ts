/** Throw-ahead lassoing and the distance-driven tug bar (docs/NUMBER_RANCH.md, decision 21). */
import { LASSO, MATH } from '../config';
import type { Circle, Vec2 } from './types';

export interface Tug {
  horseId: number;
  progress: number;
  /** Set by applyCommand on a throw-button press while already roped; consumed next advanceTug. */
  pullRequested: boolean;
  /** Seconds left before another pull is accepted, so mashing can't out-pace the cadence cap. */
  pullCooldown: number;
}

/**
 * A throw's aim, fixed in world space the instant the button is pressed. Riding afterwards must
 * not drag or re-aim the loop's end, so this is computed once per throw and never recomputed.
 */
export interface RopeThrow {
  originX: number;
  originY: number;
  dirX: number;
  dirY: number;
  range: number;
}

/** Cast a throw dead ahead of the rider's current heading, out to the reach-scaled range. */
export function castThrow(rider: { x: number; y: number; angle: number }, reach = 1): RopeThrow {
  return {
    originX: rider.x,
    originY: rider.y,
    dirX: Math.cos(rider.angle),
    dirY: Math.sin(rider.angle),
    range: LASSO.rangePx * reach,
  };
}

/**
 * True when `horse`'s centre lies within the loop's spread of the ray and inside range. The loop
 * widens by the horse's own radius, so a big horse is easier to rope (and, per the tug bar, harder
 * to tug in).
 */
export function caughtByThrow(rope: RopeThrow, horse: Circle): boolean {
  const dx = horse.x - rope.originX;
  const dy = horse.y - rope.originY;
  const along = dx * rope.dirX + dy * rope.dirY;
  if (along < 0 || along > rope.range) return false;
  const across = dx * rope.dirY - dy * rope.dirX;
  return Math.abs(across) <= LASSO.loopRadius + horse.radius;
}

/** The nearest eligible horse along the ray, or undefined on a miss. */
export function nearestOnThrow<T extends Circle>(rope: RopeThrow, horses: readonly T[],
  eligible: (horse: T) => boolean): T | undefined {
  let best: T | undefined;
  let bestAlong = Infinity;
  for (const horse of horses) {
    if (!eligible(horse) || !caughtByThrow(rope, horse)) continue;
    const along = (horse.x - rope.originX) * rope.dirX + (horse.y - rope.originY) * rope.dirY;
    if (along < bestAlong) { bestAlong = along; best = horse; }
  }
  return best;
}

/**
 * Simple centre-to-centre range check, reach-scaled. Touch ropes a tapped horse directly rather
 * than casting a ray — a phone has no visible heading to aim with — so this is what decides
 * whether the selected horse is close enough for the Lasso button to work.
 */
export function inThrowRange(rider: Vec2, horse: Circle, reach = 1): boolean {
  return Math.hypot(rider.x - horse.x, rider.y - horse.y) <= LASSO.rangePx * reach;
}

/**
 * The tug bar is purely distance-driven: it fills under `fillRangePx`, holds in the dead band up
 * to `holdRangePx`, and drains beyond that, scaled by the horse's number so bigger numbers fill
 * slower and drain faster. Pulls (see `pullHorse`) deliberately do not touch this directly — they
 * only close distance, which this then turns into progress through riding.
 */
export function stepTugBar(distance: number, horseNumber: number, progress: number, dt: number, grip = 1): number {
  const strength = horseNumber / MATH.maxHorseNumber;
  const scale = ([low, high]: readonly [number, number]) => low + (high - low) * strength;
  const rate = distance <= LASSO.fillRangePx ? scale(LASSO.fillPerSec)
    : distance >= LASSO.holdRangePx ? -scale(LASSO.drainPerSec) / Math.max(0.25, grip)
    : 0;
  return Math.max(0, Math.min(1, progress + dt * rate));
}

/**
 * A tap on the throw button while roped hauls the horse in a little and takes some speed off it
 * (not a lot — it ramps back up under the horse's own acceleration). Mutates `horse` in place
 * since the caller already owns it.
 */
export function pullHorse(rider: Vec2, horse: { x: number; y: number; speed: number }): void {
  const dx = horse.x - rider.x;
  const dy = horse.y - rider.y;
  const distance = Math.hypot(dx, dy) || 1;
  const pulled = Math.max(0, distance - LASSO.pullDistancePx);
  horse.x = rider.x + (dx / distance) * pulled;
  horse.y = rider.y + (dy / distance) * pulled;
  horse.speed *= LASSO.pullSlowFactor;
}
