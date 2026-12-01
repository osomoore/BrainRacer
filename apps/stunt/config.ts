/**
 * Math Stunt Racer tunables. Each package ADDS keys in its own section only (docs/STUNT.md package map).
 */
import type { AskKind, FeatureId, LevelId, Op, StyleId, ThemeId } from './core/types';
// StyleId stays imported for the S1 section below.

// --- orchestrator ------------------------------------------------------------------------------
export const STUNT = {
  /** Logical screen. */
  width: 1920,
  height: 1080,
  /** World px per height unit. */
  unitPx: 90,
  /** Opening gap height, units (one number tall, with a little clearance). */
  openingUnits: 1.15,
  /** Car is scaled to this height (wheels to roof), units. Must stay < openingUnits. */
  carFitUnits: 0.8,
  /** Pane i builds its world at y offset i * paneWorldOffset (cameras never overlap). */
  paneWorldOffset: 100_000,
  /** Gameplay text minimum on screen (px). */
  minTextPx: 40,
  /** localStorage key for the per-profile save. */
  saveKey: 'stunt.players.v1',
} as const;

export interface LevelSpec {
  /** Number range for every value of every equation (start, operand, result). Zero never appears. */
  minHeight: number;
  maxHeight: number;
  ops: readonly Op[];
  /** Relative weights of what is asked. */
  asks: Readonly<Partial<Record<AskKind, number>>>;
  /**
   * Mid / Advanced: at least two of the three values lie in this band, and the start or the result always does.
   * null = no band rule.
   */
  band: readonly [number, number] | null;
  /** Math-neutral tricks per panel (exactly; narrow panes ask the generator for `tricksNarrow`). */
  tricks: number;
  tricksNarrow: number;
  featurePool: readonly FeatureId[];
  panels: number;
  themes: readonly ThemeId[];
  /** Display name. */
  label: string;
}

/** The trick pool: one per panel, never repeated on a track (5 panels, 7 tricks). Water is the Splash (art may dress it as mud). */
const ALL_FUN: readonly FeatureId[] = ['loop', 'hoops', 'hill', 'bounce', 'water', 'flip', 'wire'];

export const STUNT_LEVELS: Readonly<Record<LevelId, LevelSpec>> = {
  starting: { label: 'Starting Stunts', minHeight: 1, maxHeight: 10, ops: ['+', '-'], asks: { result: 1 }, band: null,
    tricks: 1, tricksNarrow: 1, featurePool: ALL_FUN, panels: 5, themes: ['toyroom', 'beach'] },
  mid: { label: 'Mid Math', minHeight: 1, maxHeight: 20, ops: ['+', '-'], asks: { result: 1 }, band: [10, 20],
    tricks: 1, tricksNarrow: 1, featurePool: ALL_FUN, panels: 5, themes: ['desert', 'snowpeak', 'beach'] },
  advanced: { label: 'Advanced Tricks', minHeight: 1, maxHeight: 20, ops: ['+', '-'], asks: { operand: 1 }, band: [10, 20],
    tricks: 1, tricksNarrow: 1, featurePool: ALL_FUN, panels: 5, themes: ['desert', 'snowpeak', 'night'] },
  /** Freestyle: the range top and operators come from the player's Settings (this entry is the widest case: up to 100, + and -). */
  freestyle: { label: 'Freestyle', minHeight: 1, maxHeight: 100, ops: ['+', '-'], asks: { result: 1 }, band: null,
    tricks: 1, tricksNarrow: 1, featurePool: ALL_FUN, panels: 5, themes: ['desert', 'snowpeak', 'beach', 'night'] },  // no toyroom: its wallpaper sky is a tile sprite, which allocates a canvas as big as the panel
};

// --- S1 logic ----------------------------------------------------------------------------------
export const STUNT_GEOM = {
  /** Wall thickness (px). */
  wallThick: 60,
  /** Flat run after the entry wall / before the exit wall (px). The exit run is the landing platform. */
  runIn: 150,
  runOut: 420,
  /** Target panel width (px, walls included): the generator packs features into what is left. */
  panelWidth: 3500,
  /** Feature lengths (px). */
  featureLen: { loop: 460, snow: 305, water: 640, mud: 640, dip: 235, bounce: 760, wire: 600 },
  /** Loop radius (px) and where its bottom sits in the segment (fraction). */
  loopRadius: 200,
  loopAt: 0.5,
  /** Hill / dip height (units) as a smooth cosine bump. */
  hillUnits: 0.75,
  dipUnits: 0.27,
  /** Planned launches (hill, kicker, hoops, gap): kicker length (px) for the hill, flat lead-in and tail (px). */
  hillKick: 110, launchLead: 20, launchTail: 60,
  /** Mogul height (units), ramp length, launch speed and space between the two hops. */
  bumpUnits: 0.7, bumpKick: 120, bumpSpeed: 1170, bumpGap: 20, bumpLandFrac: 0.6,
  kickLen: 140, kickUnits: 0.75,
  /** Water/mud pools: depth (units) and the slope length into/out of them (px). */
  poolUnits: 0.74, poolEdge: 145, poolExit: 185, splashEntryFrac: 0.3,
  /** Gap jump: kicker (px long, units high) and exact lip speed (px/s). */
  gapKicker: 155, gapKickerUnits: 0.75, gapSpeed: 1430,
  /** Flip ramp: curved kicker length (px) and height (units), exact lip speed (px/s), extra launch angle (rad). One backflip. */
  flipKick: 130, flipUnits: 0.75, flipSpeed: 1750, flipPop: 0.24,
  /** Wire: flat lead to the pit edges (px) and the cable's sag depth (units). */
  wireLead: 40, wireDepthUnits: 0.7,
  /** Loop: speed at the top as a fraction of the entry speed (the car slows going up, speeds up coming down). */
  loopTopFrac: 0.5,
  /** Bounce pad: fraction of the segment where the pad starts, pad length, launch speed up (px/s). */
  padAt: 0.12, padLen: 140, padVy: 1650, padVx: 0.62, trickPadVx: 760, bounceLead: 50, padLandUnits: 0.6,
  /** Hoops: ramp and flight through the hoops at a fixed lip speed. */
  hoopKicker: 125, hoopKickerUnits: 0.75, hoopSpeed: 1750, hoopPop: 0.22,
  /** Curve style: smooth S-ramp length. */
  curvePerUnit: 95, curveMin: 320,
  /** Legacy styles (dev scenes). */
  mathPerUnit: { stairs: 110, ramp: 95, jump: 0, curve: 130, gatejump: 0, booster: 0, bouncer: 0, cannon: 0 } as Readonly<Record<StyleId, number>>,
  mathMin: { stairs: 220, ramp: 260, jump: 0, curve: 560, gatejump: 0, booster: 0, bouncer: 0, cannon: 0 } as Readonly<Record<StyleId, number>>,
  rampEase: 0.12,
  /** Jump style: kicker length, gap, where on the exit platform it lands, launch angle limits, arc clearance. */
  jumpKicker: 200, jumpGapBase: 420, jumpGapPerUnit: 50, jumpLandFrac: 0.3, jumpLandMaxPx: 500,
  jumpMinDeg: 16, jumpMaxDeg: 72, jumpClear: 200, jumpClearPerPx: 0.28,
  /** Gate jump: approach length and half-span (px), lip dip and wheel clearance at the gate (height units). */
  gjKicker: 130, gjAir: 200, gjDip: 0.22, gjClear: 0.2,
  /** Horizontal launch speed cap (px/s), flat before the kicker (px). */
  gjVxMax: 1650, gateFlat: 130,
  /** Length of the tangent touchdown curve back to the entry flat (px). */
  gjSettle: 96,
  /** Independent problems: entry ramp length per height unit and minimum (px), and the flat after it before the trick. */
  entryRampPerUnit: 80, entryRampMin: 140, entryRampSettle: 80,
  /** Independent problems: a rise of at least this many units from the previous landing to the start uses a cannon, with this flat after it. */
  entryCannonFrom: 6, entryCannonSettle: 100,
  /** Entry cannon arc: lead flat (px), muzzle vx as a fraction of cruise, apex above the landing point (units). */
  entryCannonLead: 30, entryCannonVx: 0.5, entryCannonApexUnits: 1.2,
  /** Independent panels: the start-number gate (thin wall, px) sits this far before the end of the entry ramp's settle flat. */
  startGateThick: 36, startGateBack: 20,
  /** Trick ground stays within this many units of its baseline (pits under gaps excluded). */
  trickMaxUnits: 0.75,
  /** Minimum visible flight for a launching trick, measured from its takeoff (px and seconds). */
  trickMinAirPx: 65, trickMinAirSec: 0.35,
  /** Hill / kicker pop: extra launch angle (rad) above the ramp slope, speeds (px/s), kicker length of the hill. */
  hillPop: 0.22, hillSpeed: 1750, kickPop: 0.18, kickSpeed: 1510,
  /** Live (operator/operand) ramps: bigger |delta| than this falls back to a steep curve in the fixed length. */
  liveDeltaCap: 9,
  /** Booster: lead flat, boost strip, ramp length (fixed part + per unit, px), crest this far below the ledge (units), extra launch
   *  angle over the ramp (rad), smallest launch tan, hop landing slope, hop distance bound (px), landing ramp length, strip speed factor. */
  boostLead: 30, boostStrip: 170, boostRamp: 200, boostPerUnit: 55, boostCrestUnits: 0.35, boostPop: 0.14, boostMinTan: 1.0,
  boostLandSlope: 0.5, boostFly: 140, boostLandLen: 130, boostSpeedFactor: 1.35,
  /** Bouncer: lead flat, apex above the landing point (units), pad launch vx as a fraction of cruise, landing ramp rise (units). */
  bouncerLead: 50, bouncerApexUnits: 1.3, bouncerVx: 0.7, bouncerLandUnits: 0.4,
  /** Cannon (big climbs): lead flat before the cannon, apex above the landing point (units), muzzle vx as a fraction of cruise,
   *  landing ramp rise (units), cannon length (px, the car rolls in over it). */
  cannonLead: 60, cannonApexUnits: 2.0, cannonVx: 0.72, cannonLandUnits: 0.4, cannonLen: 150,
  /** Climbs above `cannonBigFrom` units: apex and muzzle speed grow per extra unit so a 100-unit climb is still a real arc. */
  cannonBigFrom: 20, cannonApexPerUnit: 0.1, cannonVxPerUnit: 0.008,
  /** Ground under a non-pit flight follows the arc this far (px) below it for the last `approachLen` px before touchdown. */
  approachLen: 70, approachRise: 14, approachDrop: 8,
  /** Car wheel offset (fraction of half length) used for contact; pitch levelling before landing (s). */
  maxSeatLift: 24, wheelFrac: 0.6, levelSec: 0.25, landTau: 0.03,
  /** Car motion (world px, s): cruise speed, motor accel, minimum ground speed, how much slopes slow/speed it. */
  cruise: 1150, accel: 2600, minSpeed: 520, slopeGain: 0.3,
  gravity: 3800,
  /** Touchdown: the car keeps at most this ground speed (px/s): the landing ramp of a 100-unit drop absorbs the rest. */
  landSpeedCap: 3300,
  /** Ignore tiny clearances from crossing a ground-polyline joint within a simulation step. */
  crestClearance: 1.75,
  /** Landing: normal speed above which the car bounces, and how bouncy. */
  bounceVn: 1000, restitution: 0.22,
  /** Slow zones (fraction of cruise). */
  drag: { snow: 0.62, water: 0.72, mud: 0.58 } as Readonly<Partial<Record<FeatureId, number>>>,
  /** Loop: minimum speed around the ring; px before the loop where an airborne car is pulled down to land. */
  loopMinSpeed: 1150, loopSettle: 320,
  /** Layout: px the car must roll on its wheels before the next piece / the gate (landing runs are planned for it). */
  recoverPx: 100,
  /** Feature entry speeds include carry-over from the tallest math drops. The margin covers touchdown step variation. */
  probeFeatureEntrySpeed: 3500, probeSpeedSteps: 8, probeLandingMargin: 12, probeRunOut: 500,
  /** Airborne nose follows the velocity with this time constant (s). */
  airTurnTau: 0.16,
  /** Sim and sample rates (Hz). */
  simHz: 240,
  sampleHz: 60,
  /** Pass: px the car keeps driving after the exit wall. */
  passRunOn: 2000,
  /** Camera follow look-ahead (fraction of the visible width). */
  followLead: 0.12,
} as const;

export const STUNT_CAMERA = {
  /** Height units visible from top to bottom of a pane (fixed zoom: the track reads as one stunt course). */
  unitsPerScreen: 24,
  /** Units of ground shown below height 0 (room for the gate controls). */
  belowUnits: 4,
  /** Screen bottom starts this many units below the start height (adjusted for the gate, its controls and dips). */
  belowStart: 8,
  /** Units of track kept under the gate opening for the gate controls (at the 1P zoom). */
  controlBandUnits: 4.3,
  /** Units kept clear above the highest relevant height (room for hills above the heights). */
  topPadUnits: 4.6,
  /** Units (of unitsPerScreen) the bottom equation strip covers (= STUNT_HUD.strip.h / 1080 * unitsPerScreen). */
  stripUnits: 3.4,
  /** Aim framing: the exit wall sits at this fraction of the pane width. */
  gateFrac: 0.7,
  /** Follow smoothing time constant (s). */
  followTau: 0.18,
  /** Run: the car is kept at least this fraction of the view width from either edge. */
  followEdge: 0.22,
  /** Run all / replay: the car is kept at most this fraction of the view width from the LEFT edge (more track ahead). */
  followLead: 0.38,
  /** Aim fit: screen margin, world px framed beyond each wall for the ruler labels, smallest zoom. */
  margin: 40,
  labelPad: 170,
  /** Independent panels: world px left of the start gate that the aim view still shows (room for its number plate). */
  gateLeftPad: 170,
  /** Screen px kept beyond each wall / left of the start gate for the counter-scaled number plates (2P zooms out further). */
  labelPadPx: 120,
  minZoom: 0.34,
  /** Courses taller than the view (Freestyle): aim pan (rest on the start, glide to the opening, hold, glide back; s), where the start sits (fraction of the view). */
  panStartHold: 1.2, panMoveSec: 1.4, panOpenHold: 3.5, panStartFrac: 0.38,
  /** ...and how far below the top edge (fraction of the view height) the start / the opening sit at least. */
  panStartTop: 0.42, panOpeningTop: 0.3,
  /** Tall follow: the car stays between these fractions of the view height (from the top), camera time constant (s). */
  tallBandTop: 0.22, tallBandBottom: 0.68, tallTau: 0.07,
  maxZoom: 1.1,
} as const;

// --- S2 panel art ------------------------------------------------------------------------------
export const STUNT_ART = {
  /** Math label font size (px at zoom 1; counter-scaled so the on-screen size stays >= STUNT.minTextPx). */
  labelFontPx: 64,
  /** Enlarge the glyphs without increasing the text texture resolution or scaling the plate padding. */
  labelTextScale: 2,
  /** Plate padding, pointer height and gaps in px. Car clearance is measured from the wheel path in height units. */
  plate: { padX: 56, padY: 26, tailPx: 30, gapPx: 26, barUnits: 2, carClearUnits: 1.55, pulseScale: 0.07, blinkSec: 0.5, blinkHz: 6 },
  /** Faint height lines (one per integer height): thickness (px), alpha, every N-th one stronger. */
  heightLines: { px: 3, pxStrong: 4, alpha: 0.2, alphaStrong: 0.34, shade: 0.1, every: 5 },
  /** Transition set dressing: big flag posts at its ends (px tall), booster arch height (units), speed chevron width (px). */
  trans: { flagPx: 190, archUnits: 2.2, chevronPx: 84, hazardPx: 22, chevronDrift: 60 },
  /** Draw depths: the operation arrow is in front of the whole course; the car (and its debris) in front of the arrow. */
  arrowDepth: 75, carDepth: 80,
  fontFamily: 'Arial Black, Arial, sans-serif',
  /** Text rasterization factor (crisp when counter-scaled up). */
  textResolution: 2,
  /** Cap on the counter-scale so labels never grow absurdly big. */
  maxLabelScale: 2.6,
  /** Opening slide time (s). */
  openingSlideSec: 0.15,
  /** Ground. */
  groundDepth: 420,
  groundOvershootLeft: 1200,
  groundOvershootRight: 2600,
  /** Finish banner (after the last gate): on-screen size and the distance past the exit wall (px). */
  finish: { w: 480, h: 240, past: 520 },
  groundChunkW: 512,
  /** No baked canvas is taller or wider than this (px): the TV box's GPU texture limit. */
  canvasMaxPx: 2048,
  /** Local dirt under the strip, including the shadow and rotated ramp arrows. */
  groundBandBelow: 96,
  /** Repeat the small deep-soil pattern into one shared sheet for fewer sprites. */
  groundDeepTile: 1024,
  /** Pit floor depth under jump gaps (px below the ground line). */
  pitDepth: 230,
  /** Gate valley bottom below the ground line, and length of the painted launch lip (px). */
  gateChasmDepth: 300, gateLipMark: 32,
  stripThick: 34,
  /** Ground slice width (px) for the track strip and the kicker stripe period / chevron spacing (px along the track). */
  stripSlice: 8,
  kickStripe: 30,
  chevronEvery: 150,
  /** Gate frame bars (world px thick), thin: the gap between them is exactly the opening. */
  gateBarPx: 12,
  /** Extra wall height above maxHeight + opening (units). */
  wallTopPadUnits: 3.1,
  /** A wall texture holds at most this many unit blocks (the rest is cut into shared slices; a canvas stays under 2048 px high). */
  wallPieceBlocks: 16,
  /** Operation arrow (Q2): shaft width, head size (px) and colours (plus / minus). */
  arrow: { shaftW: 250, headW: 400, headH: 230, shaftMin: 140, headMin: 100, labelPad: 24, plus: '#40c057', minus: '#ff8a3d' },
  /** Fade (s) of the numbers of panels that are not the active one. */
  numberFadeSec: 0.25,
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
  hoopHeightUnits: 1.7,
  /** Bounce pad: dome height above the track (px), rebound wobble. */
  padDomePx: 40, padSquashSec: 0.7,
  /** Decorations: flags/cones size (px tall) and props (hill/dip) scale range. */
  flagPx: 120, conePx: 58, signPx: 150, propScale: [0.8, 1.15] as readonly [number, number],
  /** Whoop crest checker cell (px along the track). */
  checkerCell: 20,
  /** Water / mud pools: liquid alpha for the water body, wave scroll (px/s), surface wobble; mud bubble count. */
  pool: { waterAlpha: 0.92, mudAlpha: 0.96, waveSpeed: 38, waveInset: 0.55, mudBubbles: 4, rippleEvery: 0.16, splashEvery: 0.06, waterEntryDrops: 34 },
  /** R3 trick art. Big splash (plume column height px, droplets, ring waves); themes that dress the Splash as mud; wire cable. */
  bigSplash: { plumePx: 330, drops: 90, rings: 4, ringGap: 0.12, mudThemes: ['desert', 'night'] as readonly string[] },
  /** Wire trick: cable thickness (px), idle sag (px), how far above the car's ground point the cable meets the wheels, valley fill depth below the dip (px). */
  wire: { cablePx: 9, idleSagPx: 0, wheelUpPx: 6, postScale: 0.3, pitBelowPx: 200, sparkEvery: 0.1 },
  /** Flip ramp: sign / pole size (px tall) and how far before/after the lip they stand. */
  flip: { signPx: 230, polePx: 290, signBefore: 70, poleAfter: 30 },
  /** Trackside party: bunting sections hung from the wall tops, flag flutter speed (rad/s) and size (px tall), speed-line spacing (s). */
  party: { buntingSagPx: 170, buntingSectionPx: 128, flutter: 7, flutterAmp: 0.14, streakEvery: 0.035, bigLand: 0.5, bobPx: 12 },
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
    labelStroke: '#14213d',
    badge: '#ffd43b', badgeText: '#14213d', glow: '#fff176',
  },
} as const;

// --- S3 car ------------------------------------------------------------------------------------
export const STUNT_CAR = {
  /**
   * ONE world scale for every Race Shop rig (design px -> world px), so bodies keep their real proportions (a van is
   * taller than a sports car, a pickup longer) and accessories never shrink the body. 0.34 makes the default van
   * (size.medium, road wheels, soft springs: 212 design px) about carFitUnits * unitPx (72 px) tall. Tested in dims.test.ts.
   */
  worldScale: 0.34,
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
  /** Floating equation row (no bar), y of its center. */
  eqY: 66,
  eqFont: 80,
  eqBoxW: 136,
  eqBoxH: 108,
  unknownColor: 0xffd43b,
  /** Fills of the unknown box after a run (light, so the dark border and digits always contrast). */
  passTint: 0x8df2a0,
  failTint: 0xff8a8a,
  boxBorder: 0x1b1b3a,
  /** Result animation: values shake, then fly into the equation. */
  result: { shakeSec: 0.4, shakeHz: 6, shakeAmpPx: 9, flySec: 0.5, staggerSec: 0.07 },
  /** Bottom equation strip: height (px, pane bottom up), gap between tokens, pass pulse / fail shake. */
  strip: { h: 156, gap: 22, backAlpha: 0.88 },
  /** Place-value reveal (Freestyle, Show calculation): sizes (px), column width, intro timings (s), hint font. */
  calc: { font: 112, smallFont: 60, colW: 130, rowH: 128, flySec: 0.6, introSec: 0.3, hintFont: 44, subFont: 60, subW: 380, stepSec: 0.32, moveSec: 0.5, holdSec: 0.4, back: 0x14213d, hi: 0xffd43b, carry: 0xff9f43, good: 0x8df2a0 },
  smallFont: 52,
  /** Mobile: width of each big + / − answer button (px; height = strip.h). */
  mobileStepW: 180,
  menuW: 96,
  goColor: 0x5bd16a,
  runAllColor: 0x8fd3ff,
  plusColor: 0xbdf2c4,
  minusColor: 0xffc9c9,
  selectRing: 0xffd43b,
  /** Panes narrower than this (split screen) use `compact` sizes. */
  compactBelow: 1400,
  /** Launch row margin from the pane edges and gap between its buttons (screen px). */
  launchRow: { inset: 16, left: 44, gap: 12 },
  /** Gate controls: band height at the pane bottom (= the ground below height 0), button sizes. */
  full: { bandH: 180, btnW: 150, btnH: 78, btnFont: 52, gap: 12, goW: 200, goH: 150, goFont: 64 },
  /** Hold to repeat on the up/down buttons (s): first repeat after `delay`, then every `every`, `fast` after `fastAfter`. */
  /** Replay intro card: one row per equation. */
  replay: { rowH: 76, font: 60, introSec: 3.2 },
  hold: { delay: 0.42, every: 0.12, fast: 0.06, fastAfter: 1.4 },
  compact: { bandH: 180, btnW: 124, btnH: 78, btnFont: 46, gap: 10, goW: 160, goH: 140, goFont: 56 },
} as const;

export const STUNT_PLAY = {
  /** Pause after a pass before the next panel is framed (s). */
  passHold: 0.9,
  /** In a chained run, the bottom equation switches to the next panel once the car is this fraction of the way across it. */
  nextEquationFrac: 1 / 3,
  /** Camera move to frame a new panel (s). */
  frameSec: 0.7,
  /** HUD region origin in world space (far from both panes' worlds). */
  hudOrigin: { x: -200_000, y: -200_000 },
  /** Finish screen: seconds before the results card. */
  finishHold: 1.4,
  /** Panels left of the window stay built while any part is within this many px of the view. */
  keepMargin: 80,
  /** Crash debris under a gate jump falls this far below the pit's rims (px). */
  pitFloor: 160,
  /** Track start: pause before the first panel's demo run (s). */
  demoDelaySec: 1.2,
} as const;

/** Super Silly Strong replay: the solved track at extra-high speed; the car bounces and resets, never smashes. */
export const STUNT_SILLY = {
  /** Launch / kicker / cannon / cruise speed multiplier for the first try at each panel. */
  speedScale: 2.0,
  /** Bounce pads / cannons launch with the normal planned velocity times this (the car overshoots: too high / too far). */
  padOvershoot: 1.35,
  /** While airborne from a pad / cannon launch, playback runs at this fraction of real time (slow motion). */
  padSlowmo: 0.85,
  /** Loop entry in silly mode: a car this close (px) before / after the loop's start, and no higher than `loopCatchY` above its bottom, is caught into the loop. */
  loopCatchX: 140, loopCatchY: 300,
  /** After the finish the car drives on until it is this far (px) past the screen edge, at most `driveOffSec`. */
  driveOffPad: 200, driveOffSec: 4,
  /** Each reset on a panel multiplies the scale by this (never below 1). */
  scaleDecay: 0.82,
  /** After this many resets on one panel the car restarts that panel from its entry at normal speed. */
  restartAfter: 4,
  /** A reset puts the car this far (px) behind the last place it was on the ground. */
  resetBackPx: 260,
  /** A fall is shown until the car is this far (px) below the panel's ground. */
  fallShowPx: 900,
  /** A run that goes nowhere is cut after this long (s). */
  maxAttemptSec: 9,
  /** Blink time after a reset (s). */
  blinkSec: 0.7,
  /** The exit wall: how far (px) outside the opening the car's contact point may be before it bounces, and the bounce. */
  gateSlackPx: 30, wallRestitution: 0.35, wallKeepVy: 0.8,
  /** A grounded car meeting a rise taller than this (units) in one step hits it as a wall. */
  wallRiseUnits: 0.5,
  /** An airborne car this close (px) above a pad's ground as it crosses the pad still fires it. */
  padCatchY: 160,
  /** ...and one this close (px) above it is fired in place (no snap onto the pad); higher still flies over. */
  padReachY: 200,
  banner: 'SUPER SILLY!',
} as const;

/** Settings panel (and the defaults stored in the save). */
export const STUNT_SETTINGS = {
  defaults: { op: 'both', showCalc: true, freestyleMax: 30 },
  freestyle: { min: 30, max: 100, step: 10 },
} as const;

export const STUNT_DEBUG = {
  /** The hub Debug button is hidden for now; while hidden, the overlay stays off even if it was left on. */
  showButton: false,
  storageKey: 'brainracer.stunt.debug',
  button: { w: 260, h: 120, font: 40, inset: 24 },
  cornerInset: 16,
  font: 32,
  sampleMs: 1000,
  stackLines: 3,
} as const;

/** Track generator (logic/generator.ts): transition-style choice from the height change d = result - start. */
export const STUNT_GEN = {
  /** |d| at or below this (and every drop): a plain gap 'jump'. */
  curveMaxDelta: 2,
  /** A change this small (|result - start|) is allowed on at most one panel per track. */
  smallChangeMax: 2,
  /** Independent problems: largest height difference between the previous landing and the next start (keeps the entry ramp short). */
  entryRampMaxUnits: 5,
  /** Independent problems: largest rise (units) the entry cannon is asked to lift (non-Freestyle). */
  entryCannonMaxUnits: 12,
  /** Going up past curveMaxDelta: medium climbs use a bounce pad or a booster strip; from cannonMinDelta up the cannon fires the car. */
  cannonMinDelta: 6,
  /** Freestyle, one operator, continuous: the first start lies in this far share of the range (sub: top, add: bottom). */
  spreadStartShare: 0.6,
  /** Freestyle spread: a step's operand is at most this times the room left divided by the panels left. */
  spreadStepFactor: 2,
  upWeights: { booster: 1, bouncer: 1 },
} as const;

// --- S3 garage ---------------------------------------------------------------------------------
export const STUNT_GARAGE = {
  /** Vertical layout, fractions of the pane height (centres). */
  titleY: 0.07, groundY: 0.37, vehicleY: 0.50, aspectY: 0.62, itemY: 0.75, captionY: 0.855, doneY: 0.94,
  /** Preview car: the car is drawn this many times bigger than on the track, within these pane fractions. */
  previewMaxW: 0.62, previewMaxH: 0.27, previewMaxScale: 5,
  tileH: 120, tileGap: 16,
  /** Item tile width and vehicle tile width (px). */
  itemW: 200, vehicleW: 270,
  /** Aspect order in the garage (aspects with only one option are hidden). */
  aspects: ['paint', 'wheels', 'extra', 'bumpers', 'engine', 'springs', 'shape'],
} as const;

/** Star rewards: first-try stars, perfect-track bonus and the unlock thresholds (logic/rewards.ts). */
export const STUNT_REWARDS = {
  /** Total stars per next cosmetic / per next vehicle. */
  starsPerCosmetic: 10,
  starsPerVehicle: 50,
  /** Extra stars when every gate of a track was passed on the first try (levels not listed: none). */
  perfectBonus: { mid: 1, freestyle: 3 } as Partial<Record<LevelId, number>>,
  /** Save version that zeroed everyone's stars once (older saves restart at 0 stars). */
  resetVersion: 4,
} as const;

// --- music (Brain Racer's rendered loops in public/audio/music) -------------------------------------
export type StuntMusicName = 'title' | 'candy' | 'race' | 'volcano' | 'underground' | 'industrial';
export const STUNT_MUSIC = {
  /** Menu / hub / garage / settings / player join. */
  menu: 'title' as StuntMusicName,
  /** World -> music file. */
  byTheme: { toyroom: 'candy', beach: 'race', desert: 'volcano', snowpeak: 'underground', night: 'industrial' } as Record<ThemeId, StuntMusicName>,
  /** Playback-rate factor while a Super Silly Strong replay runs. */
  sillyRate: 1.5,
  volume: 0.6,
  fadeSec: 0.6,
} as const;
export const stuntMusicFor = (theme: ThemeId | null): StuntMusicName => (theme ? STUNT_MUSIC.byTheme[theme] : STUNT_MUSIC.menu);
