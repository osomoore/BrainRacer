/**
 * Math Stunt Racer — pure contracts (orchestrator-owned; sub-agents propose changes in their report).
 * No Phaser, no DOM. See docs/STUNT.md.
 *
 * Coordinates: heights are integer UNITS on the ruler (0 = ground, up = positive). World pixels: +x right, +y down,
 * `worldY = geom.groundY - height * geom.unitPx`.
 */

// ------------------------------------------------------------------ levels and problems

export type LevelId = 'starter' | 'easy' | 'medium' | 'hard';
export const LEVEL_IDS: readonly LevelId[] = ['starter', 'easy', 'medium', 'hard'];

export type Op = '+' | '-';

/** start op operand = result. */
export interface Equation { start: number; op: Op; operand: number; result: number }

/**
 * What the player works out. Registry in logic/problems.ts (`PROBLEM_KINDS`). New kinds (e.g. 'compare')
 * are added there; renderers switch on `kind` and fall back gracefully.
 */
export type AskKind = 'result' | 'operator' | 'operand';

/** A player's current answer. Number answers are entered digit by digit (see NumberEntry). */
export type Answer =
  | { kind: 'number'; value: number }
  | { kind: 'operator'; op: Op };

export interface Problem {
  ask: AskKind;
  eq: Equation;
  /** Answer shown when the panel opens (never the correct one). */
  initial: Answer;
  /** Smallest / largest number the entry allows (number answers). */
  min: number; max: number;
}

/** Outcome of an answer: where the car really goes vs. where the gap is. Pass = arrival === opening. */
export interface Outcome {
  pass: boolean;
  /** Height the car's path reaches at the exit wall (may be outside 0..maxHeight: clamped by geometry). */
  arrival: number;
  /** Floor height of the opening in the exit wall. */
  opening: number;
  /** Ramp delta the car drives (signed units), = arrival - start. */
  rampDelta: number;
}

// ------------------------------------------------------------------ place-value number entry

/** Index 0 = ones, 1 = tens. */
export type Place = 0 | 1;

/** Digit-by-digit entry: places change independently (no carrying). */
export interface NumberEntry {
  /** digits[0] = ones, digits[1] = tens. */
  digits: [number, number];
  /** Selected place. */
  place: Place;
  /** How many places are shown (1 when max < 10). */
  places: 1 | 2;
  min: number; max: number;
}

export type EntryAction = 'left' | 'right' | 'up' | 'down';

// ------------------------------------------------------------------ track

/** Ramp style registry key (logic/styles.ts). Extensible: add new ids there. */
/** `curve` = smooth S-ramp (default), `jump` = kicker + air to the exit platform; `stairs`/`ramp` = legacy looks. */
export type StyleId = 'curve' | 'jump' | 'gatejump' | 'stairs' | 'ramp';

/** Math-neutral stunt feature registry key (logic/features.ts). */
export type FeatureId = 'loop' | 'snow' | 'water' | 'hoops' | 'mud' | 'hill' | 'dip' | 'gap' | 'bounce' | 'bumps' | 'kicker';

/** Backdrop theme (art only). */
export type ThemeId = 'toyroom' | 'desert' | 'snowpeak' | 'beach' | 'night';

export interface Panel {
  index: number;
  problem: Problem;
  style: StyleId;
  /** In driving order, all before the math ramp. Each starts and ends at the same height. */
  features: readonly FeatureId[];
  theme: ThemeId;
  /** Seed for cosmetic variation inside the panel. */
  seed: number;
}

export interface Track {
  seed: number;
  level: LevelId;
  /** Highest ruler height on this track (9 or 19). */
  maxHeight: number;
  panels: readonly Panel[];
}

// ------------------------------------------------------------------ geometry

export type SegmentKind = 'entry' | 'feature' | 'math' | 'exit';

/** One stretch of a panel, left to right. x in world px; heights in units. */
export interface Segment {
  kind: SegmentKind;
  feature?: FeatureId;
  x0: number; x1: number;
  /** Height at start and end (units). Feature segments: h0 === h1. */
  h0: number; h1: number;
}

/** Ground outline the art draws (world px, closed under the line down to the floor). */
export interface GroundShape {
  /** Polyline along the top of the drivable ground, left to right. */
  top: readonly Pt[];
  /** True where the car flies (jump style): the art draws no ground under these x ranges. */
  gaps: readonly [number, number][];
}

export interface Pt { x: number; y: number }

/** Stunt extras along a panel (world px), from the features and the math style. The run sim and the art read these. */
export interface StuntBits {
  loops: { x: number; y: number; r: number; segment: number }[];
  pads: { x0: number; x1: number; y: number; vy: number; segment: number }[];
  /** Kickers: speed is set on [x0, x1]; at the lip (x1) the car leaves with exactly (vx, vy) when given. */
  kicks: { x0: number; x1: number; speed: number; vx?: number; vy?: number; segment: number }[];
  hoops: { x: number; y: number; segment: number }[];
  slows: { x0: number; x1: number; factor: number; segment: number }[];
  /** Sunken water / mud pools: the ground dips to the pool floor; the art fills it up to `surfaceY` in front of the car. */
  pools: { x0: number; x1: number; surfaceY: number; floorY: number; kind: 'water' | 'mud'; segment: number }[];
}

/** Everything the art needs to draw one panel. Built by logic/geometry.ts `panelGeometry`. */
export interface PanelGeometry {
  unitPx: number;
  /** World x of the panel's left edge and y of height 0 (pane offset already applied). */
  originX: number;
  groundY: number;
  /** Panel width (px). */
  width: number;
  maxHeight: number;
  entryWallX: number;
  exitWallX: number;
  wallThick: number;
  /** Opening gap height (px) = STUNT.openingUnits * unitPx. */
  openingPx: number;
  segments: readonly Segment[];
  /** Ground for the CURRENT ramp delta (changes live in operator/operand panels). */
  ground: GroundShape;
  style: StyleId;
  stunts: StuntBits;
  /** Where the next panel's entry wall goes: the exit wall itself, or past the landing bowl after a gate jump. */
  nextOriginX: number;
}

// ------------------------------------------------------------------ run plan

/** One sample of the car's motion. Times in seconds from launch. */
export interface PathSample {
  t: number;
  x: number; y: number;
  /** Car body rotation (rad, 0 = facing +x level; loop goes through 2π). */
  angle: number;
  airborne: boolean;
  /** Landing this sample: impact strength 0..1 (squash, dust, bounce sound). */
  land?: number;
  /** Index into geometry.segments. */
  segment: number;
}

/** What happens during a run, planned before launch (pure). */
export interface RunPlan {
  outcome: Outcome;
  samples: readonly PathSample[];
  /** Total seconds until the car stops (pass: through the opening and off the panel; crash: impact moment). */
  duration: number;
  /** Crash only: impact point (world px) and the car's velocity there (px/s). */
  impact?: { x: number; y: number; vx: number; vy: number; t: number };
  /** Times the car enters/leaves each feature segment, for art reactions. */
  featureTimes: readonly { segment: number; feature: FeatureId; enter: number; leave: number }[];
}

/** Camera framing for a pane (pure, from logic/camera.ts). */
export interface ViewFrame { zoom: number; centerX: number; centerY: number }

// ------------------------------------------------------------------ save

export interface StuntPlayerSave {
  version: 1;
  stars: number;
  level: LevelId;
  /** Unlocked Race Shop variant ids (cosmetic). */
  unlocked: string[];
  /** The car the player drives: aspect id -> variant id (Race Shop ids). */
  car: Record<string, string>;
  tracksDone: number;
}
