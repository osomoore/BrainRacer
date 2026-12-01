/**
 * Math Stunt Racer — pure contracts (orchestrator-owned; sub-agents propose changes in their report).
 * No Phaser, no DOM. See docs/STUNT.md.
 *
 * Coordinates: heights are integer UNITS on the ruler (0 = ground, up = positive). World pixels: +x right, +y down,
 * `worldY = geom.groundY - height * geom.unitPx`.
 */

// ------------------------------------------------------------------ levels and problems

/** Starting Stunts (1–10, find the result), Mid Math (1–20, result), Advanced Tricks (1–20, find the operand). */
export type LevelId = 'starting' | 'mid' | 'advanced' | 'freestyle';
/** The three fixed levels. Freestyle (range and operators from the player's Settings) is separate: see ALL_LEVEL_IDS. */
export const LEVEL_IDS: readonly LevelId[] = ['starting', 'mid', 'advanced'];
/** Every track type a save or a replay can name. */
export const ALL_LEVEL_IDS: readonly LevelId[] = [...LEVEL_IDS, 'freestyle'];

export type Op = '+' | '-';

/** start op operand = result. */
export interface Equation { start: number; op: Op; operand: number; result: number }

/**
 * What the player works out. Registry in logic/problems.ts (`PROBLEM_KINDS`). New kinds (e.g. 'compare')
 * are added there; renderers switch on `kind` and fall back gracefully.
 */
export type AskKind = 'result' | 'operator' | 'operand';
// 'operator' stays in the registry for later; no level asks it today.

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
// Kept for later (bigger numbers). Gameplay today steps the answer by one (logic/numberEntry.ts `stepNumber`).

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
/**
 * Math TRANSITION styles (start height -> result height, placed between tricks). `curve` = gentle S-ramp (small
 * changes); `jump` = launch kicker, flight, landing ramp on the new level (up: launch ramp; down: small lip, drop-off
 * and catch ramp); `booster` = speed strip + steep ramp up; `bouncer` = bounce pad up onto a ledge.
 * `gatejump`, `stairs`, `ramp` are legacy (dev scenes only). The end-gate jump is NOT a style: every panel has one.
 */
export type StyleId = 'curve' | 'jump' | 'booster' | 'bouncer' | 'cannon' | 'gatejump' | 'stairs' | 'ramp';

/**
 * Math-neutral stunt feature registry key (logic/features.ts). The trick POOL (config STUNT_LEVELS) is loop, hoops, hill,
 * bounce, water (Splash; art may dress it as mud on some themes), flip, wire. snow, mud, dip, gap, bumps and kicker stay
 * as registry ids for dev scenes and tests only; the generator never picks them.
 */
export type FeatureId = 'loop' | 'snow' | 'water' | 'hoops' | 'mud' | 'hill' | 'dip' | 'gap' | 'bounce' | 'bumps' | 'kicker' | 'flip' | 'wire';

/** Backdrop theme (art only). */
export type ThemeId = 'toyroom' | 'desert' | 'snowpeak' | 'beach' | 'night';

export interface Panel {
  index: number;
  problem: Problem;
  /** Style of the math transition. */
  style: StyleId;
  /** Math-neutral tricks in driving order. Each starts and ends at the same height. */
  features: readonly FeatureId[];
  /** How many tricks come before the math transition (0..features.length): the transition sits between tricks. */
  mathAt: number;
  /** Same for every panel of a track. */
  theme: ThemeId;
  /** Seed for cosmetic variation inside the panel. */
  seed: number;
  /**
   * Independent problems: the previous panel's landing height when it differs from this panel's start. The entry flat
   * then carries a short ramp from this height to `problem.eq.start`, before the trick.
   */
  entryFrom?: number;
}

export interface Track {
  seed: number;
  level: LevelId;
  /** Tricks per panel the track was generated with. */
  tricks: number;
  /** Lowest / highest height on this track (1 and 10 or 20). Zero never appears. */
  minHeight: number;
  maxHeight: number;
  theme: ThemeId;
  panels: readonly Panel[];
  /** Independent problems (each panel's start is chosen freely). Absent = continuous problems. */
  independent?: boolean;
  /** Freestyle only: the range top and operators it was generated with. */
  freestyle?: FreestyleSetup;
  /** Other levels: the single operator the track was generated with. Absent = both. */
  op?: FreestyleOp;
}

// ------------------------------------------------------------------ geometry

/**
 * `entry` = flat at the start height right after the entry gate (on panels after the first it is where the car lands
 * from the previous gate jump); `feature` = a trick; `math` = the transition; `exit` = flat at the arrival height
 * plus the gate kicker, ending at the exit gate.
 */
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
  pads: { x0: number; x1: number; y: number; vy: number; /** launch vx (px/s); default cruise*padVx */ vx?: number; segment: number }[];
  /** Booster strips: the car's speed is set to `speed` while on [x0, x1]. */
  boosts?: { x0: number; x1: number; speed: number; segment: number }[];
  /** Kickers: speed is set on [x0, x1]; at the lip (x1) the car leaves with exactly (vx, vy) when given. */
  kicks: { x0: number; x1: number; speed: number; vx?: number; vy?: number; segment: number }[];
  hoops: { x: number; y: number; segment: number }[];
  slows: { x0: number; x1: number; factor: number; segment: number }[];
  /** Sunken water / mud pools: the ground dips to the pool floor; the art fills it up to `surfaceY` in front of the car. */
  pools: { x0: number; x1: number; surfaceY: number; floorY: number; kind: 'water' | 'mud';
    /** World x where the car's front meets the water (the drop-in edge): trigger the really big splash when the car crosses it. */
    entryX?: number; segment: number }[];
  /**
   * Flip ramps: the car leaves the lip at `lipX` and does ONE backflip before touching down (see PathSample.spin).
   * `landX` is where it touches down.
   */
  flips?: { lipX: number; landX: number; segment: number }[];
  /**
   * Wire tricks: the ground stops at the pit edge `x0` and resumes at `x1`; a cable is anchored at ground height on both
   * edges (`postL`, `postR`, world px). The car rides the cable: car y = baseY + depth * wireDip(u), u = (x - x0) /
   * (x1 - x0) (logic/features.ts), deepest mid-span. The art draws the pit and the cable as two straight spans from the
   * anchors to the car's wheels, so the sag travels with the car; `depth` (px) is the deepest sag.
   */
  wires?: { x0: number; x1: number; baseY: number; depth: number; postL: Pt; postR: Pt; segment: number }[];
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
  /** Where the next panel starts. Gates are shared: this is the exit wall (the next panel's entry wall). */
  nextOriginX: number;
  /** The gate jump at the end (every panel): kicker lip and where the flight crosses the gate. */
  gate?: { lipX: number; lipY: number; vx: number; vy: number };
  /** State the car arrives with when entered through the shared gate (absent on panel 0): airborne at the entry wall's far face. */
  handover?: CarState;
  /** Anchor for the math label (above the transition). */
  mathLabel?: { x: number; y: number };
}

/** The car at one instant; carried from one panel's leg to the next. y-down world px, angle in rad. */
export interface CarState { x: number; y: number; vx: number; vy: number; angle: number; airborne: boolean; speed: number }

// ------------------------------------------------------------------ run plan

/** One sample of the car's motion. Times in seconds from launch. */
export interface PathSample {
  t: number;
  x: number; y: number;
  /** Car body rotation (rad, 0 = facing +x level; loop goes through 2π). */
  angle: number;
  airborne: boolean;
  /**
   * Flip ramp only: EXTRA body rotation (rad, <= 0 = backflip, nose up and back) to ADD to `angle` when drawing. It eases
   * from 0 at takeoff to exactly -2*PI at touchdown and then stays -2*PI on every later sample of the run (visually the
   * same as 0, and safe to interpolate between samples); absent (0) before takeoff and on every other trick.
   * Pass/fail never reads it.
   */
  spin?: number;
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
  /** Pass with a next panel: the car's state at the hand-over plane (far face of the exit wall). */
  exit?: CarState;
  featureTimes: readonly { segment: number; feature: FeatureId; enter: number; leave: number }[];
}

/** Camera framing for a pane (pure, from logic/camera.ts). */
export interface ViewFrame { zoom: number; centerX: number; centerY: number }

// ------------------------------------------------------------------ save

/** Last finished track. The trick count identifies replays saved under an older course layout. */
export interface CompletedTrack {
  level: LevelId;
  seed: number;
  tricks: number;
  answers: Answer[];
  /** The track was generated with independent problems. */
  independent?: boolean;
  /** Freestyle tracks: the range and operators they were generated with. */
  freestyle?: FreestyleSetup;
  /** Other levels: the single operator used (absent = both). */
  op?: FreestyleOp;
}

export type FreestyleOp = 'add' | 'sub' | 'both';
/** What a Freestyle track reads from the Settings. */
export interface FreestyleSetup { max: number; op: FreestyleOp }

/** Per-profile Settings. */
export interface StuntSettings {
  /** Addition / Subtraction / Both for every level. Both = continuous problems; one operator = independent problems. */
  op: FreestyleOp;
  /** Show the calculation (used by Freestyle). */
  showCalc: boolean;
  /** Freestyle number range top (30..100 in steps of 10). */
  freestyleMax: number;
}

/** Save v4 (v2/v3 saves load with 0 stars: one-time star reset; older ones are wiped: early beta). */
export interface StuntPlayerSave {
  version: 4;
  stars: number;
  level: LevelId;
  /** Vehicle bodies owned (Race Shop `body.*` ids): van at start, sports car after a Mid Math track, pickup
   *  (`body.truck`) after an Advanced Tricks track. */
  vehicles: string[];
  /** Body being driven (one of `vehicles`). */
  vehicle: string;
  /** Unlocked visible cosmetic Race Shop variant ids (shared by every vehicle). Never bodies or invisible parts. */
  unlocked: string[];
  /** Equipped cosmetics: aspect id -> variant id (Race Shop ids, no `body`, `size` is always medium). */
  car: Record<string, string>;
  tracksDone: number;
  /** Tracks finished per level. */
  completed: Partial<Record<LevelId, number>>;
  lastTrack: CompletedTrack | null;
  settings: StuntSettings;
}
