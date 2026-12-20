import { LASSO, MATH, RIDE, TOUCH } from '../config';
import type { Circle, Vec2 } from './types';

export interface Tug {
  horseId: number;
  progress: number;
  touch?: boolean;
  pullCooldown?: number;
  pullRequested?: boolean;
}

function gap(rider: Vec2, horse: Circle): number {
  return Math.hypot(rider.x - horse.x, rider.y - horse.y) - RIDE.radius - horse.radius;
}

export function inThrowRange(rider: Vec2, horse: Circle, reach = 1): boolean {
  return gap(rider, horse) <= LASSO.throwGap * reach;
}

export function stepTug(rider: Vec2, horse: Circle & { number: number }, progress: number, dt: number): number;
export function stepTug(rider: Vec2, horse: Circle & { number: number }, progress: number, dt: number,
  touch: true, pull?: boolean, cooldown?: number): { progress: number; cooldown: number };
export function stepTug(rider: Vec2, horse: Circle & { number: number }, progress: number, dt: number,
  touch: false, pull: false, cooldown: number, grip: number): number;
export function stepTug(rider: Vec2, horse: Circle & { number: number }, progress: number, dt: number,
  touch = false, pull = false, cooldown = 0, grip = 1): number | { progress: number; cooldown: number } {
  if (touch) {
    const nextCooldown = Math.max(0, cooldown - dt);
    const acceptedPull = pull && nextCooldown <= 0;
    return {
      progress: Math.max(0, Math.min(1, progress - TOUCH.pullDecayPerSec * dt + (acceptedPull ? TOUCH.pullProgress : 0))),
      cooldown: acceptedPull ? TOUCH.pullIntervalSec : nextCooldown,
    };
  }
  const strength = horse.number / MATH.maxHorseNumber;
  const scale = ([low, high]: readonly [number, number]) => low + (high - low) * strength;
  const rate = gap(rider, horse) <= scale(LASSO.closeGap) ? scale(LASSO.fillPerSec) : -scale(LASSO.drainPerSec) / Math.max(0.25, grip);
  return Math.max(0, Math.min(1, progress + dt * rate));
}
