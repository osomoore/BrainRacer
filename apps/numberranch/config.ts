/** Number Ranch tunables (docs/NUMBER_RANCH.md). */
import type { Op } from './logic/types';

export const NUMBERRANCH = {
  width: 1920,
  height: 1080,
  /** Gameplay text minimum on screen (px). */
  minTextPx: 40,
  /** localStorage key (shared/storage.ts) for per-profile operation/difficulty picks. */
  saveKey: 'numberranch.players.v1',
  adminKey: 'numberranch.admin.v1',
  scoreKey: 'numberranch.scores.v1',
} as const;

export const HORSE = {
  radiusBase: 47,
  radiusPerNumber: 0.25,
  maxRadius: 83,
  speedBase: 225,
  speedPerNumber: 1.5,
  maxSpeed: 440,
  fleeSpeedMult: 1.18,
  mass: 2,
  accel: 1700,
  stopDecel: 1900,
  turnRateRad: 5,
  grazeSec: [1.4, 4] as const,
  walkSec: [1.6, 4.5] as const,
  wanderReach: 280,
  fleeSec: 1.3,
  threatRadius: 195,
  separationRadius: 205,
  separationStrength: 1.2,
  escapeSec: 2.2,
  /** 40 ambient horses + up to five answer horses and decoys per rider. */
  ambientCount: 40,
  initialNearRider: 6,
  initialSpread: [240, 970] as const,
  activeDistance: 1750,
  spawnAttempts: 64,
  spawnClear: 12,
  spawnViewMargin: 30,
  answerRingSpacing: 72,
  answerRingAttempts: 6,
  answerSpokes: 24,
} as const;

export const TARGET = {
  candidates: 6,
  searchDistance: 850,
  flickEnter: 0.62,
  flickReset: 0.24,
  /** Right stick of a standard gamepad; the shared PadMap provides left stick and buttons. */
  rightStickX: 2,
  rightStickY: 3,
  tapSlop: 12,
} as const;

export const LASSO = {
  throwGap: 325,
  closeGap: [187, 105] as const,
  initialProgress: 0.34,
  fillPerSec: [0.46, 0.33] as const,
  drainPerSec: [0.37, 0.60] as const,
  returnSpawnOffset: 125,
} as const;

export const TOWN = {
  radius: 145,
  awardSec: 1.6,
} as const;

export const MAX_FRAME_SEC = 1 / 20;

export const PASTURE_VIEW = {
  /** Simulation pixels per normalized horse length. */
  units: 96,
  inclineDegrees: 60,
  verticalSpan: 1060,
  lookAhead: 105,
  turnTau: 0.3,
  maxTurnRad: 3,
  cameraDistance: 70,
  groundMargin: 1800,
  gaitSpeed: [12, 150, 330] as const,
  riderColors: [0xffd43b, 0x59c8ff] as const,
} as const;

export const GRAPHICS_OPTIONS = {
  model: [
    { value: 'low', label: 'Field 168' },
    { value: 'detail', label: 'Field 300' },
    { value: 'kernelcad', label: 'KernelCAD' },
    { value: 'quaternius', label: 'Quaternius' },
  ],
  scenery: [0, 0.35, 0.65, 1],
  resolution: [0.5, 0.75, 1],
  animationHz: [0, 10, 15, 30, 60],
} as const;

/** Initial comparison settings until the models are measured on the TV box. */
export const INITIAL_GRAPHICS = {
  model: 'low',
  scenery: 0.65,
  resolution: 0.75,
  animationHz: 15,
  shadows: true,
  labels: true,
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

/**
 * Collision foundation (logic/collision.ts): positional push-apart only — no restitution, no stun and
 * no per-frame speed cost. Sliding is proportional because cancelling the overlap cancels exactly the
 * into-surface part of the motion; a flat speed cost here would compound while touching and feel sticky.
 */
export const COLLISION = {
  /** Uniform grid cell size (px) for the broadphase. */
  gridCell: 300,
  obstaclePadding: 8,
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
