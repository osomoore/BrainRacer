/** Number Ranch tunables (docs/NUMBER_RANCH.md). */
import type { Op } from './logic/types';

export const NUMBERRANCH = {
  width: 1920,
  height: 1080,
  /** localStorage key (shared/storage.ts) for per-profile operation/difficulty picks. */
  saveKey: 'numberranch.players.v1',
  adminKey: 'numberranch.admin.v1',
  scoreKey: 'numberranch.scores.v1',
} as const;

export const STARTER_HORSE_NUMBER = 1;

export const CATALOG_SIZE_SCALE = { miniature: 0.68, small: 0.86, normal: 1, large: 1.22, giant: 1.43 } as const;
export const CATALOG_HORSE_MOVEMENT = {
  acceleration: [0.96, 1.33],
  turning: [0.89, 1.24],
  mass: [0.85, 1.35],
  maxTugStrength: 0.75,
  gallopBase: 0.51,
  gallopPerNumber: 0.005,
  gallopPerSpeedStat: 0.0035,
  accelerationBase: 0.55,
  accelerationPerNumber: 0.005,
  accelerationPerStat: 0.004,
  staminaBase: 0.94,
  staminaPerStat: 0.0046,
  mountedBase: 0.97,
  mountedPerPoint: 0.0025,
  mountedMaxStat: 111,
} as const;

/** Shared horse movement and endurance defaults. */
export const RIDE = {
  /** Reference gallop speed (px/s). */
  maxSpeed: 620,
  /** Retained for the low-level legacy steer-and-throttle simulation. */
  maxReverseSpeed: 200,
  /** Acceleration toward the requested screen-relative speed (px/s^2). */
  accel: 1200,
  /** Braking when direction is released (px/s^2). */
  stopDecel: 1650,
  /** Maximum directional turn rate; gives a much tighter radius than the old broad steering arc. */
  turnRateRad: 5.4,
  /** Collision radius (px) and mass (collision foundation). */
  radius: 42,
  mass: 3,
  normalSpeedPercent: 70,
  gallopDurationSec: 8,
  staminaRecoverySec: 6.25,
  cornerSpeedFloorPercent: 20,
  /** Rope/lariat loop: spin rate while riding (rad/s) and orbit radius (px, placeholder art). */
  lariatSpinRad: 14,
  lariatRadius: 52,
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
  sharedHerdBudget: [8, 12] as const,
  nearbyMountLevels: 10,
  encounterBandWeights: [15, 80, 5] as const,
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

export const PROCEDURAL_HORSE = {
  ...HORSE,
  accel: RIDE.accel,
  stopDecel: RIDE.stopDecel,
  turnRateRad: RIDE.turnRateRad,
  cornerSpeedFloorPercent: RIDE.cornerSpeedFloorPercent,
  catalogCruiseScale: 0.72,
  fleeSpeedMult: 0.90 / 0.72,
  resumeGallopStamina: 0.35,
  wildGallopPercent: 90,
  pursuitRadius: 620,
  cutRange: [390, 510] as const,
  cutAngle: [0.55, 0.95] as const,
  cutCooldown: 1.45,
  cutDuration: 0.32,
  escapeLookAheadSec: 0.42,
  escapeProbeDistance: 135,
  escapeRecheckSec: 0.16,
  escapeDetourSec: 0.45,
} as const;

export const TOUCH = {
  /** Tap-to-select hit padding (px) beyond a horse's own radius — touch only (decision 21). */
  tapSlop: 12,
  arrivalRadius: 40,
  brakingDistance: 135,
  tugBrakingDistance: 90,
} as const;

export const DEXTERITY_JUMP = {
  minDexterity: 1.12,
  minSpeed: 260,
  maxPropRadius: 48,
  approachDistance: 72,
  flightSec: 0.36,
  maxFlightSec: 1.2,
  forwardAlignment: 0.55,
} as const;

/**
 * Lasso: throw-ahead (docs/NUMBER_RANCH.md, decision 21, 2026-12-20). Targeting is gone for pads
 * and keyboards — A throws the rope straight ahead along the rider's current heading, and the tug
 * bar is driven purely by centre-to-centre distance, the same rule for every input.
 */
export const LASSO = {
  /** Throw reach: 5 horse lengths (PASTURE_VIEW.units is 96px per length, so 480px). */
  rangePx: 480,
  breakRangeMult: 1.45,
  tensionDrainMult: 1.25,
  /** Loop spread: about one horse width either side of the aim ray, widened by the target's own
   *  radius — a cone of roughly +/-7.8 degrees for the smallest horse, +/-12 for the largest. */
  loopRadius: 19,
  /** Tug bar starts half full. */
  initialProgress: 0.5,
  catchPullUpSec: 0.6,
  catchStopSec: 1.45,
  catchSideClearance: 18,
  /** Fills under 2 lengths (192px); the gap between here and `holdRangePx` is a dead band where
   *  the bar holds; drains past `holdRangePx`. Measured centre to centre (not the gap/surface
   *  distance `inThrowRange` and `canLasso` use), so the "lengths" language means what it says. */
  fillRangePx: 192,
  /** Drains past 4 lengths (384px). */
  holdRangePx: 384,
  fillPerSec: [0.46, 0.33] as const,
  drainPerSec: [0.37, 0.60] as const,
  /** Tapping the throw button again while roped triggers a "jerk": the horse is hauled toward the
   *  rider over a short animated drag (never an instant jump) and knocked down in speed once at
   *  the start. Each jerk costs `jerkCost` of the tug bar directly, which is now what stops mashing
   *  (user, 2026-12-20) — there is no throw/pull cooldown any more. NEEDS FEEL-TUNING. */
  jerkDistancePx: 96,
  jerkDurationSec: 0.28,
  jerkCost: 0.3,
  pullSlowFactor: 0.85,
  /** Outbound flight in seconds at full cast distance. A miss takes the same time to return. */
  throwDurationSec: 0.55,
  returnSpawnOffset: 125,
} as const;

export const TOWN = {
  radius: 145,
  awardSec: 1.6,
  trainingSaveDistance: 700,
} as const;

export const MAX_FRAME_SEC = 1 / 20;

export const PASTURE_VIEW = {
  /** Simulation pixels per normalized horse length. */
  units: 96,
  cameraDistance: 70,
  zoomAtRest: 20,
  zoomAtSpeed: 24,
  zoomTau: 0.38,
  /** Regional camera lift easing time (seconds). */
  regionalLiftTau: 0.38,
  regionalLiftPercent: 200 / 3,
  groundMargin: 1800,
  gaitSpeed: [12, 150, 330] as const,
  riderColors: [0xffd43b, 0x59c8ff] as const,
} as const;

export const INITIAL_GRAPHICS = {
  model: 'quaternius',
  angle: 55,
  zoom: PASTURE_VIEW.zoomAtRest,
  scenery: 0.65,
  resolution: 1,
  animationHz: 30,
  shadows: true,
  labels: true,
} as const;

/** Keep phone animation updates at half the desktop rate. */
export const PHONE_GRAPHICS = { animationHz: 15 } as const;

export const PASTURE_SETTINGS = {
  saveKey: 'numberranch.pasture.v1',
  herdRange: [4, 120] as const,
  maxSeed: 0xffffffff,
} as const;

export type RideDifficulty = 'easy' | 'medium' | 'hard';
export const OPS: readonly Op[] = ['add', 'subtract', 'multiply'];
export const DIFFICULTIES: readonly RideDifficulty[] = ['easy', 'medium', 'hard'];
export const OP_LABEL: Readonly<Record<Op, string>> = { add: 'Adding', subtract: 'Subtracting', multiply: 'Multiplying' };
export const DIFFICULTY_LABEL: Readonly<Record<RideDifficulty, string>> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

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

/** First terrain pass: central grassland, dry outer country, and a rideable sandstone canyon. */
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
  grasslandRadius: 1900,
  canyon: { centerX: 4620, centerY: 3000, halfLength: 1320, halfWidth: 430, segmentsPerWall: 5 },
} as const;

export const WORLD_STREAM = {
  regionSize: 50_000,
  regionSizeRange: [50_000, 100_000] as const,
  /** Width in world pixels of an ordinary stream. Swim/deep channels scale from this. */
  riverWidth: 82,
  riverWidthRange: [48, 240] as const,
  /** Lake occurrence and radius multiplier; zero produces rivers without large lakes. */
  waterCoverage: 1,
  waterCoverageRange: [0, 2] as const,
  chunkSize: 1_250,
  renderRadius: 3,
  maxRenderRadius: 4,
  buildsPerFrame: 2,
  physicsRadius: 2,
  horseRange: 2_350,
  horseRefreshSeconds: .25,
  maxSavedVacancies: 64,
  swimSpeedPercent: 43,
  swimStaminaSeconds: 5,
} as const;
