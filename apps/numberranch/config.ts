/**
 * Number Ranch tunables (docs/NUMBER_RANCH.md). Stage 1 only: riding, split-screen cameras, collision
 * foundation and a first-pass world. Horses, lassoing, the corral and math come in a later job —
 * their tunables will live here too, in their own section.
 */
import type { Op } from './logic/types';

export const NUMBERRANCH = {
  width: 1920,
  height: 1080,
  /** Gameplay text minimum on screen (px). */
  minTextPx: 40,
  /** localStorage key (shared/storage.ts) for per-profile operation/difficulty picks. */
  saveKey: 'numberranch.players.v1',
  /** localStorage key for the admin-chord debug overlay toggle. */
  debugKey: 'numberranch.debug',
} as const;

export type RideDifficulty = 'easy' | 'medium' | 'hard';
export const OPS: readonly Op[] = ['add', 'subtract', 'multiply'];
export const DIFFICULTIES: readonly RideDifficulty[] = ['easy', 'medium', 'hard'];
export const OP_LABEL: Readonly<Record<Op, string>> = { add: 'Adding', subtract: 'Subtracting', multiply: 'Multiplying' };
export const DIFFICULTY_LABEL: Readonly<Record<RideDifficulty, string>> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** Rider movement: direct-translation (stick direction = travel direction), kid-forgiving. */
export const RIDE = {
  /** Cruise speed (px/s). */
  maxSpeed: 620,
  /** How fast the rider speeds up toward the stick's target velocity (px/s^2). */
  accel: 2600,
  /** How fast the rider slows down when the stick is released/centered (px/s^2); bigger than accel for a quick stop. */
  stopDecel: 3400,
  /** Below this speed (px/s) the rider's facing stops following velocity (no jitter standing still). */
  turnMinSpeed: 12,
  /** Facing turn rate cap (rad/s): forgiving, no spin-out (facing is cosmetic, never fights the stick). */
  turnRateMaxRad: 9,
  /** Collision radius (px) and mass (collision foundation). */
  radius: 42,
  mass: 3,
  /** Rope/lariat loop: spin rate while riding (rad/s) and orbit radius (px, placeholder art). */
  lariatSpinRad: 10,
  lariatRadius: 52,
} as const;

/** Touch joystick (mobile, single player only). */
export const TOUCH_STICK = {
  baseX: 220,
  baseY: 860,
  baseRadius: 150,
  capRadius: 70,
  deadzone: 0.12,
} as const;

/** Collision foundation (logic/collision.ts): positional push-apart, no restitution/stun. */
export const COLLISION = {
  /** Uniform grid cell size (px) for the broadphase. */
  gridCell: 300,
  /** Velocity kept after a circle-circle bump (the rest is lost; no reflection). */
  bumpSpeedKeep: 0.85,
} as const;

/** World first pass: open grassland, scattered rocks/cactus, a few cliff segments. Placeholder art. */
export const WORLD = {
  width: 6000,
  height: 6000,
  /** Radius (px) around each spawn point kept clear of obstacles. */
  spawnClear: 500,
  rockCount: 26,
  rockRadius: [34, 64] as const,
  cactusCount: 22,
  cactusRadius: [22, 40] as const,
  /** Obstacles are immovable (infinite mass) for collision purposes. */
  obstacleMass: 1e6,
  cliffCount: 5,
  cliffSegLen: [500, 1100] as const,
  /** Rejection-sampling attempts per placed obstacle before giving up (keeps generation bounded). */
  placeAttempts: 40,
} as const;
