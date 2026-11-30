/**
 * Math Stunt Racer tunables. Each package ADDS keys in its own section only (docs/STUNT.md package map).
 */
import type { AskKind, FeatureId, LevelId, Op, StyleId, ThemeId } from './core/types';

// --- orchestrator ------------------------------------------------------------------------------
export const STUNT = {
  /** Logical screen. */
  width: 1920,
  height: 1080,
  /** World px per height unit. */
  unitPx: 90,
  /** Opening gap height, units. */
  openingUnits: 1.6,
  /** Car is scaled to this height (wheels to roof), units. Must stay < openingUnits. */
  carFitUnits: 1.2,
  /** Pane i builds its world at y offset i * paneWorldOffset (cameras never overlap). */
  paneWorldOffset: 100_000,
  /** Gameplay text minimum on screen (px). */
  minTextPx: 40,
  /** localStorage key for the per-profile save. */
  saveKey: 'stunt.players.v1',
} as const;

export interface LevelSpec {
  /** Highest ruler height (9 or 19: every tens/ones combination is valid). */
  maxHeight: number;
  operand: readonly [number, number];
  ops: readonly Op[];
  style: StyleId;
  /** Relative weights of what is asked. */
  asks: Readonly<Partial<Record<AskKind, number>>>;
  /** Features per panel [min, max]. */
  features: readonly [number, number];
  featurePool: readonly FeatureId[];
  panels: number;
  themes: readonly ThemeId[];
}

export const STUNT_LEVELS: Readonly<Record<LevelId, LevelSpec>> = {
  starter: { maxHeight: 9, operand: [1, 3], ops: ['+'], style: 'stairs', asks: { result: 1 }, features: [0, 1],
    featurePool: ['loop', 'water', 'snow'], panels: 4, themes: ['toyroom'] },
  easy: { maxHeight: 9, operand: [1, 5], ops: ['+', '-'], style: 'stairs', asks: { result: 1 }, features: [1, 1],
    featurePool: ['loop', 'water', 'snow', 'mud'], panels: 5, themes: ['toyroom', 'beach'] },
  medium: { maxHeight: 19, operand: [1, 9], ops: ['+', '-'], style: 'ramp', asks: { result: 3, operator: 0.5, operand: 0.5 },
    features: [1, 2], featurePool: ['loop', 'water', 'snow', 'mud', 'hoops'], panels: 6, themes: ['desert', 'snowpeak', 'beach'] },
  hard: { maxHeight: 19, operand: [2, 9], ops: ['+', '-'], style: 'jump', asks: { result: 3, operator: 1, operand: 1 },
    features: [1, 2], featurePool: ['loop', 'water', 'snow', 'mud', 'hoops'], panels: 8, themes: ['desert', 'snowpeak', 'night'] },
};

// --- S1 logic ----------------------------------------------------------------------------------
export const STUNT_GEOM = {
  /** Wall thickness (px). */
  wallThick: 60,
  /** Flat run after the entry wall / before the exit wall (px). */
  runIn: 260,
  runOut: 320,
  /** Feature lengths (px). */
  featureLen: { loop: 520, snow: 460, water: 460, hoops: 520, mud: 420 } as Readonly<Record<FeatureId, number>>,
  /** Loop radius (px). */
  loopRadius: 170,
  /** Math segment length per unit of |delta| (px), with a minimum. */
  mathPerUnit: { stairs: 110, ramp: 95, jump: 0 } as Readonly<Record<StyleId, number>>,
  mathMin: { stairs: 220, ramp: 260, jump: 640 } as Readonly<Record<StyleId, number>>,
  /** Jump style: kicker length and air distance (px). */
  jumpKicker: 220,
  /** Car cruise speed (px/s) and feature speed factors. */
  speed: 520,
  featureSpeed: { loop: 1.25, snow: 0.6, water: 0.75, hoops: 1.1, mud: 0.55 } as Readonly<Record<FeatureId, number>>,
  /** Run sample rate (Hz). */
  sampleHz: 60,
  /** Pass: px the car keeps driving after the exit wall. */
  passRunOn: 420,
  /** Jump gravity (px/s^2). */
  gravity: 1800,
  /** Jump style: extra math-segment length per unit of |delta| (px) so big jumps stay flyable. */
  jumpExtraPerUnit: 110,
  /** Jump kicker tilt limits (deg) and how far the arc's apex rises above the higher end (px). */
  jumpKickerMinDeg: 14,
  jumpKickerMaxDeg: 50,
  jumpApexUp: 60,
  jumpApexDown: 110,
  /** Extra apex height per px of jump distance (keeps long jumps at a sane speed). */
  jumpApexPerPx: 0.16,
  /** Hoops feature: hop height (px). */
  hoopHop: 80,
  /** Tiny suspension bob (px) for the flat features. */
  featureBob: { loop: 0, snow: 0, water: 4, hoops: 0, mud: 3 } as Readonly<Record<FeatureId, number>>,
  /** Ramp style: fraction of the length used to round each end. */
  rampEase: 0.12,
  /** Camera follow look-ahead (fraction of the visible width). */
  followLead: 0.15,
} as const;

export const STUNT_CAMERA = {
  /** Margin around the framed content (px, screen). */
  margin: 70,
  /** World px framed beyond each wall for the ruler labels. */
  labelPad: 170,
  minZoom: 0.32,
  maxZoom: 1.1,
  /** Follow smoothing time constant (s). */
  followTau: 0.25,
} as const;

// --- S2 panel art ------------------------------------------------------------------------------
export const STUNT_ART = {
  /** Gameplay-text font sizes (px at zoom 1; counter-scaled so the on-screen size stays >= STUNT.minTextPx). */
  fontPx: 60,
  rampFontPx: 76,
  openingFontPx: 84,
  fontFamily: 'Arial Black, Arial, sans-serif',
  /** Text rasterization factor (crisp when counter-scaled up). */
  textResolution: 2,
  /** Cap on the counter-scale so labels never grow absurdly big. */
  maxLabelScale: 2.6,
  /** Label spacing safety factor (label screen height * this must fit in one step). */
  labelSpacing: 1.12,
  /** Opening slide time (s). */
  openingSlideSec: 0.15,
  /** Ground. */
  groundDepth: 420,
  groundOvershootLeft: 1200,
  groundOvershootRight: 1200,
  groundChunkW: 1024,
  /** Pit floor depth under jump gaps (px below the ground line). */
  pitDepth: 260,
  stripThick: 26,
  /** Extra wall height above maxHeight + opening (units). */
  wallTopPadUnits: 0.9,
  /** Ruler nubs poking out of the wall (px). */
  nubLen: 18,
  /** Wall wobble when hit. */
  wobbleSec: 0.55,
  wobbleAmpPx: 16,
  /** Focus pulse speed (rad/s). */
  pulseRate: 7,
  /** Backdrop extends this far beyond the panel (px) and this many units above maxHeight. */
  backdropPadX: 3600,
  backdropPadUnits: 10,
  backdropBelow: 1400,
  /** Hoops: ring centre height above the path (units) and ring height (units). */
  hoopCenterUnits: 1.15,
  hoopHeightUnits: 2.1,
  /** Feature spray throttle (s between bursts). */
  sprayEvery: 0.045,
  /** Palette (CSS hex). */
  col: {
    ink: '#1b1b3a',
    track: '#ff9f1c', trackEdge: '#fff3b0', trackDark: '#c76a00',
    dirtA: '#9a6a3f', dirtB: '#6f4626', dirtDeep: '#47301d',
    stairA: '#ffd43b', stairB: '#4dabf7',
    wallEntryA: '#3b82f6', wallEntryB: '#60a5fa',
    wallExitA: '#ef4444', wallExitB: '#f87171',
    tick: '#ffffff', tickTen: '#ffd43b',
    label: '#ffffff', labelTen: '#ffd43b', labelOpening: '#7CFC8A', labelStroke: '#14213d',
    badge: '#ffd43b', badgeText: '#14213d', glow: '#fff176',
  },
} as const;

// --- S3 car ------------------------------------------------------------------------------------
export const STUNT_CAR = {
  /** Debris gravity (px/s^2), matches the dev boot's arcade gravity. */
  gravity: 1600,
  /** Seconds a piece lives after the crash before it poofs, plus a small per-piece stagger (s). */
  debrisLife: 1.4,
  lifeStagger: 0.05,
  poofMs: 260,
  /** Hard clamp on any piece speed (px/s) and the minimum impact speed assumed (px/s). */
  maxSpeed: 1500,
  minImpact: 320,
  /** Bounce restitution per piece kind. */
  bounce: { body: 0.45, wheel: 0.5, spring: 0.6, bumper: 0.5, engine: 0.5, extra: 0.45 } as Readonly<Record<string, number>>,
  /** Below this vertical speed a bounce stops (px/s). */
  restSpeed: 90,
  /** Ground drag per second: rolling wheels vs sliding/tumbling pieces. */
  rollDrag: 0.9,
  slideDrag: 3.2,
  spinDrag: 2.2,
  /** Contact radius grows back to full over time so pieces near the floor do not snap (px/s). */
  radiusGrow: 400,
  /** Star sparkles at the impact. */
  sparkCount: 4,
  sparkMs: 520,
  /** Landing squash after a jump. */
  landSquash: { sx: 1.14, sy: 0.82, ms: 110 },
  /** Reassemble: puff, then a springy pop. */
  reassembleMs: 520,
  reassemblePuffMs: 240,
  /** Happy bounce at the finish. */
  celebrateMs: 1600,
} as const;

// --- orchestrator: HUD and play ----------------------------------------------------------------
export const STUNT_HUD = {
  topBarH: 130,
  bottomBarH: 270,
  barColor: 0x14213d,
  barAlpha: 0.82,
  eqFont: 84,
  eqBoxW: 140,
  eqBoxH: 112,
  unknownColor: 0xffd43b,
  smallFont: 52,
  dialW: 130,
  dialH: 150,
  dialGap: 270,
  digitFont: 110,
  arrowW: 96,
  arrowH: 84,
  selectTint: 0xfff1a8,
  opW: 170,
  goW: 250,
  goH: 150,
  goColor: 0x5bd16a,
  menuW: 110,
  menuH: 110,
  /** Panes narrower than this (split screen) use `compact` control sizes. */
  compactBelow: 1400,
  compact: { dialW: 108, dialH: 140, dialGap: 220, arrowW: 82, arrowH: 80, goW: 190, opW: 150, digitFont: 96 },
} as const;

export const STUNT_PLAY = {
  /** Pause after a pass before the next panel is framed (s). */
  passHold: 0.35,
  /** Camera move to frame a new panel (s). */
  frameSec: 0.7,
  /** HUD region origin in world space (far from both panes' worlds). */
  hudOrigin: { x: -200_000, y: -200_000 },
  /** Finish screen: seconds before the results card. */
  finishHold: 1.4,
} as const;
