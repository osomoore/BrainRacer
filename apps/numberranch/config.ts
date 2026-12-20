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

/** Rider movement: steer-and-throttle (stick X turns, stick Y drives), kid-forgiving. */
export const RIDE = {
  /** Cruise speed (px/s). */
  maxSpeed: 620,
  /** Backing-up speed (px/s): deliberately slower than forward. */
  maxReverseSpeed: 200,
  /** How fast the rider speeds up toward the throttle's target speed (px/s^2). */
  accel: 2600,
  /** How fast the rider slows down when the throttle is released (px/s^2); bigger than accel for a quick stop. */
  stopDecel: 3400,
  /** Turn rate (rad/s) at full stick. ~160 deg/s: quick enough to feel responsive, slow enough not to spin out. */
  turnRateRad: 2.8,
  /** Collision radius (px) and mass (collision foundation). */
  radius: 42,
  mass: 3,
  /** Rope/lariat loop: spin rate while riding (rad/s) and orbit radius (px, placeholder art). */
  lariatSpinRad: 10,
  lariatRadius: 52,
} as const;

/**
 * Arithmetic: operand ranges per difficulty and operation (decision 9), scoring bands (decision 8),
 * answer-horse decoys (decision 2) and corral capacity (decision 11).
 */
export const MATH = {
  range: {
    easy: { add: { min: 1, max: 10 }, subtract: { min: 1, max: 10 }, multiply: { min: 1, max: 5 } },
    medium: { add: { min: 1, max: 20 }, subtract: { min: 1, max: 20 }, multiply: { min: 1, max: 10 } },
    hard: { add: { min: 1, max: 50 }, subtract: { min: 1, max: 50 }, multiply: { min: 1, max: 12 } },
  },
  /** Points = floor(largerOperand / scoreBand) + 1, so both under 10 scores 1, under 20 scores 2, etc. */
  scoreBand: 10,
  /** Near-miss numbers spawned alongside an answer horse so the hunt needs a real look, not a glance. */
  decoyOffsets: [1, -1, 10, -10] as const,
  /** Largest number a horse can carry: hard multiply tops out at 12 x 12. */
  maxHorseNumber: 144,
  /** Completed equations before a town trip. Default 5; the admin screen exposes this as a slider. */
  corralEquations: 5,
  corralEquationsRange: [1, 10] as const,
} as const;

/** Touch joystick (mobile, single player only). */
export const TOUCH_STICK = {
  baseX: 220,
  baseY: 860,
  baseRadius: 150,
  capRadius: 70,
  deadzone: 0.12,
} as const;

/**
 * Collision foundation (logic/collision.ts): positional push-apart only — no restitution, no stun and
 * no per-frame speed cost. Sliding is proportional because cancelling the overlap cancels exactly the
 * into-surface part of the motion; a flat speed cost here would compound while touching and feel sticky.
 */
export const COLLISION = {
  /** Uniform grid cell size (px) for the broadphase. */
  gridCell: 300,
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
