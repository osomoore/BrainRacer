import { LASSO, MATH, RIDE } from '../config';
import type { Circle, Vec2 } from './types';

export interface Tug {
  horseId: number;
  progress: number;
}

function gap(rider: Vec2, horse: Circle): number {
  return Math.hypot(rider.x - horse.x, rider.y - horse.y) - RIDE.radius - horse.radius;
}

export function inThrowRange(rider: Vec2, horse: Circle): boolean {
  return gap(rider, horse) <= LASSO.throwGap;
}

export function stepTug(rider: Vec2, horse: Circle & { number: number }, progress: number, dt: number): number {
  const strength = horse.number / MATH.maxHorseNumber;
  const scale = ([low, high]: readonly [number, number]) => low + (high - low) * strength;
  const rate = gap(rider, horse) <= scale(LASSO.closeGap) ? scale(LASSO.fillPerSec) : -scale(LASSO.drainPerSec);
  return Math.max(0, Math.min(1, progress + dt * rate));
}
