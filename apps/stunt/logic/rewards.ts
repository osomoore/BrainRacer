/** Star rewards: first-try stars, perfect-track bonus, unlock thresholds. Pure (no Phaser). */
import { STUNT_REWARDS } from '../config';
import type { LevelId } from '../core/types';

export interface TrackStars { base: number; bonus: number; total: number }

/** One star per gate passed on its first try; a bonus when every gate was (Mid +1, Freestyle +3, others none). */
export function starsForTrack(firstTryPasses: number, panels: number, level: LevelId): TrackStars {
  const n = Math.max(1, Math.floor(panels));
  const base = Math.max(0, Math.min(Math.floor(firstTryPasses) || 0, n));
  const bonus = base === n ? STUNT_REWARDS.perfectBonus[level] ?? 0 : 0;
  return { base, bonus, total: base + bonus };
}

/** How many cosmetics the stars have earned. */
export const cosmeticsEarned = (stars: number): number => Math.floor(Math.max(0, stars) / STUNT_REWARDS.starsPerCosmetic);

/** How many vehicles the stars have earned beyond the first. */
export const extraVehiclesEarned = (stars: number): number => Math.floor(Math.max(0, stars) / STUNT_REWARDS.starsPerVehicle);

export interface RewardProgress {
  /** Stars toward the next cosmetic (0 .. starsPerCosmetic - 1) and the size of that track. */
  inTrack: number;
  size: number;
  /** Stars still to earn for the next cosmetic / the next vehicle. */
  toCosmetic: number;
  toVehicle: number;
}

export function rewardProgress(stars: number): RewardProgress {
  const s = Math.max(0, Math.floor(stars));
  const { starsPerCosmetic: c, starsPerVehicle: v } = STUNT_REWARDS;
  return { inTrack: s % c, size: c, toCosmetic: c - (s % c), toVehicle: v - (s % v) };
}

export interface RewardRows {
  /** Filled yellow stars on the 10-slot row (toward a new part) and its size. */
  yellow: number;
  yellowSlots: number;
  /** Filled red stars on the 5-slot row (parts won toward a new car) and its size. */
  red: number;
  redSlots: number;
}

/** Two-row tracker: yellow fills to a part, each part fills one red star, a full red row is a car. */
export function rewardRows(stars: number): RewardRows {
  const s = Math.max(0, Math.floor(stars));
  const { starsPerCosmetic: c, starsPerVehicle: v } = STUNT_REWARDS;
  const redSlots = v / c;
  return { yellow: s % c, yellowSlots: c, red: Math.floor(s / c) % redSlots, redSlots };
}
