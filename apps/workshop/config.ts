/**
 * Adventure Workshop tunables. Packages may ADD keys inside their own section only.
 * No magic numbers in screens/logic: put them here.
 */
import type { WorkshopId } from './core/types';

export const STAGE = { w: 1920, h: 1080 } as const;

// ---------------------------------------------------------------- engine (apps/workshop/logic)
/** Bump when challenges are built, worded or checked differently; saved open cards are then re-dealt on load. */
// Bumped 2026-12-18: generated card length now follows the profile's CURRENT reading level (board.ts's
// `maxStages`), so a profile moved to New Reader re-deals its unfinished cards at the short length instead of
// keeping the 3-stage ones it was dealt before.
export const CHALLENGE_RULES_VERSION = 26;
export const FAERY_CHALLENGE_RULES_VERSION = 30;
export const challengeRulesVersion = (workshop: WorkshopId): number =>
  workshop === 'faery' ? FAERY_CHALLENGE_RULES_VERSION : CHALLENGE_RULES_VERSION;

export const WS_BIRTHDAY_HELP = {
  panelHeight: 900,
  firstGoalY: 545,
  goalGap: 70,
  helpButtonY: 803,
  actionY: 928,
  firstPickY: 305,
  pickGap: 48,
  noteY: 215,
} as const;

export const WS_START_ASPECTS = { 1: 4, 2: 5, 3: 6 } as const;

/**
 * Bump to force every Faery profile back to a fresh start on its next load: starting wallet, the reading level's
 * own stations, nothing bought, no birthdays completed, no backgrounds earned. Used once to retire the playtest
 * hand-out (a 300-Butterfly top-up plus all ten stations opened on every load), which made it impossible to see
 * how the game actually paces for a new player. Normal play is now the only mode outside Admin.
 *
 * The reset runs in `save.ts`'s `normalizeProgress` and stamps `resetVersion`; `shell/store.ts` includes that
 * field in its rewrite check so the marker is persisted even for a profile the reset did not visibly change.
 * Without that, an already-fresh profile would be wiped again on every single load.
 */
export const FAERY_RESET_VERSION = 1;

/** Room "Home" button: how it draws attention while an earned background is still unseen. */
export const WS_FAERY_HOME = {
  pulseScale: 1.06,
  pulseMs: 620,
} as const;
export const WS_ASPECT_ORDER: Readonly<Record<string, readonly string[]>> = {
  race: ['wheels', 'engine', 'paint', 'size', 'springs', 'body', 'gears', 'bumpers', 'shape', 'extra'],
  dino: ['color', 'teeth', 'body', 'size', 'claws', 'tail', 'head', 'legs', 'move', 'extra'],
  // Faery order is tuned for BIRTHDAY feasibility, not just shop variety. A New Reader opens the first four
  // and one more per `WS_BUDDIES.winsPerUnlock` wins, and a birthday is only ever offered once the player OWNS
  // a loadout that clears every stage of a story. Lantern (glow) and Song (the `song:*` tags) are what most
  // stories need, so with them 8th and 6th no story at all was reachable before ~20 wins and only three before
  // ~40 - a measured dead zone that a slow player sat in for days. Promoting them to 5th and 6th gives 2
  // stories by ~10 wins, 6 by ~20 and all ten by ~30. See `logic/birthdayPacing.test.ts`, which pins that curve.
  // `element` deliberately stays in the starting four: it is the signature particle effect and no New Reader
  // should wait for it. Changing this list also reprices parts (`priceOf` charges `WS_PRICES.starting` only for
  // aspects in `startingAspects`), so re-check the pacing test's costs after any edit.
  faery: ['clothes', 'wings', 'wand', 'element', 'lantern', 'song', 'shoes', 'head', 'extra', 'friend'],
};

export const WS_PRICES = {
  starting: [2, 4],
  laterFirst: 8,
  step: 4,
} as const;

export const WS_RULES = {
  /** Offered challenges on the board. */
  boardSize: 3,
  startWallet: 4,
  offersPerAspect: 2,
  payoutPerRequirement: 1,
  adminCurrencyGrant: 10,
  /** Admin Mode sandbox challenge count. */
  adminBoardSize: 10,
  /** Failed attempts on one challenge before its hint shows. */
  hintAfterFails: 3,
  /** Failure lines (each naming a fix) on the results screen and remembered on the card. */
  failLinesMax: 2,
  recentTriesPerPlayer: 300,
  /** New challenges: every solution must differ from the last winning build in at least this many aspects (relaxed to 1 if impossible, never 0). */
  minChangedAspects: 2,
  /** Maximum unfinished challenges retained (active ones never dropped). */
  maxSavedChallenges: 60,
  /** Generator: first-time wins per tier step (tier = min(maxTier, floor(firstWins / winsPerTier))). */
  winsPerTier: 3,
  maxTier: 6,
  /** New Reader (reading level 1) boards: generated challenges have at most this many stages. */
  starterMaxStages: 2,
  /** Random generator attempts before searching fallback candidates. */
  genAttempts: 200,
  genVersion: 3,
  /** Chance that a new challenge is preferred to need the most recently bought variant. */
  newestChance: 0.4,
  /** Generator shape per tier (index = tier, last row repeats): stage count range and requirements-per-stage range. */
  tierTable: [
    { stages: [1, 1], reqs: [1, 1] },
    { stages: [1, 1], reqs: [1, 2] },
    { stages: [1, 2], reqs: [1, 1] },
    { stages: [2, 2], reqs: [1, 2] },
    { stages: [2, 3], reqs: [1, 2] },
  ] as ReadonlyArray<{ stages: readonly [number, number]; reqs: readonly [number, number] }>,
} as const;

// ---------------------------------------------------------------- shell / UI (apps/workshop/shell, ui)
export const WS_UI = {
  /** Minimum gameplay text size (projector rule). */
  minFont: 40,
  font: '"Trebuchet MS", "Arial Rounded MT Bold", Arial, sans-serif',
  colors: {
    ink: 0x1b1b3a,
    paper: 0xffffff,
    yellow: 0xffd23f,
    green: 0x2fb84f,
    red: 0xe8232a,
    blue: 0x2b8cff,
    focus: 0xffd23f,
    p1: 0xff5a5f,
    p2: 0x2bb3ff,
  },
  /** Minimum tap target (px) for any button a kid presses. */
  tapMin: 120,
  /** Room's touch Back button: smaller and tucked into the top-left corner, clear of the part buttons below it. */
  roomBack: { x: 92, y: 68, w: 170, h: 120, fontSize: 40 },
  /** The globe has a separate 120 px hit area around its smaller round face. */
  worldButton: { inset: 18, y: 68, diameter: 96, declineMs: 1800 },
  /** Ignore another Back press for this long after leaving a variant or part view (ms). */
  backGuardMs: 500,
  radius: 28,
  maxPlayers: 2,
  titleJoin: { cardW: 760, cardH: 210, cardY: 520, textGap: 8 },
  /** Pane divider width in 2-player mode. */
  dividerW: 12,
  /** Admin status marker in the top-right edge of the stage. */
  adminPill: { inset: 5, h: 40, padX: 16, font: 28 },
  /** Reading-level sample sentences (profile creation / reading screens). */
  readingSamples: {
    1: 'Hop in!',
    2: 'Build a car that can cross the muddy field.',
    3: 'Equip your vehicle with enough traction to cross slippery ground.',
  },
  /** Public-beta notice on the title screen (grown-ups read it; never shown during runs). */
  beta: {
    line1: 'Under construction — progress may be lost.',
    line2: 'Thanks for testing! Tell us what you think.',
    y: 895, w: 1500, h: 124, fill: 0xfff4c2,
    // The canvas fits a fixed 1920 × 1080 stage even on phones.
    mobile: { y: 906, w: 1700, h: 300, headingY: 866, headingSize: 84, detailY: 1000, detailSize: 76, playY: 615 },
  },
} as const;

// ---------------------------------------------------------------- admin (apps/workshop/shell/admin)
export const WS_ADMIN = {
  /** Admin gear gate: a x b with both factors in [min, max]. */
  gateMin: 6,
  gateMax: 9,
  gateMaxDigits: 3,
  /** Grown-up screen text size (>= 36 px) and list metrics. */
  font: 40,
  rowH: 84,
  visibleRows: 9,
  editControls: { width: 280, height: WS_UI.tapMin, gap: 24, bottom: 22 },
  /** Admin gear icon: faint visible size and the larger invisible pointer hit area (px). */
  gearSize: 56,
  gearHit: 150,
  gearAlpha: 0.35,
} as const;

/** Wallet badge centres in pane coordinates; touchRoom/touchBoard leave the shared touch Back target clear. */
export const WS_WALLET = {
  wide: { x: 126, y: 80 }, tall: { x: 480, y: 80 },
  /** Touch-only placements leave the shared top-left Back target clear. */
  touchRoom: { x: 385, y: 80 }, tallRoom: { x: 720, y: 68 }, touchBoard: { x: 126, y: 185 },
} as const;

/**
 * Single source of truth for whether the win-based buddy system is active in a workshop. Faery Tale has its own
 * companion aspect (`friend`), so its room, run and board logic suppress buddies entirely (unlock, sprite, bar,
 * station) rather than scattering `ws === 'faery'` checks.
 */
export const WS_BUDDIES_ENABLED: Readonly<Record<WorkshopId, boolean>> = { race: true, dino: true, faery: false };

export const WS_BUDDIES = {
  winsPerUnlock: 10,
  celebrationMs: 2200,
  driftMs: 720,
  peekMs: 240,
  hopMs: 175,
  /** Room flight arcs and the final pose when the buddy points at a station. `swoopMaxTiltDeg`/
   *  `swoopTurnRateDegPerSec` are the (optional, opt-in) damping for `flightPose`'s point-to-point swoop: much
   *  tighter than `maxTiltDeg` (used by the instant `pointAngle`/orbit tilt) so following the selection up and
   *  down reads as a gentle lean, not a steep bank. */
  fly: {
    arc: 0.22, minTurnPx: 50, maxOffsetPx: 130, maxTiltDeg: 55, flipDeadPx: 24, perchGapPx: 12,
    swoopMaxTiltDeg: 20, swoopTurnRateDegPerSec: 240,
  },
  /** Shared "squash before you flip" turn animation for any buddy flight (see screens/room/buddyFlight.ts's
   *  `advanceTurnSkew`): squashes horizontally to `minScaleX` over half of `durationMs`, flips facing at the
   *  midpoint, then stretches back to full width over the other half. */
  turn: { minScaleX: 0.4, durationMs: 220 },
  run: {
    size: { wide: 150, tall: 110 },
    leadMs: 1150,
    slowHoldMs: 280,
    movingPxSec: 150,
    slowPxSec: 85,
    followRate: 10,
  },
  room: {
    wide: { signX: 1450, signY: 110, barX: 405, barW: 64, buddyX: 1490, buddySize: 170 },
    tall: { signX: 126, signY: 1000, buddyX: 738, buddySize: 84 },
  },
  roomStrip: { x: 400, y: 68, w: 410, h: 60 },
  signW: 230,
  signH: 128,
  barY: 550,
  barH: 516,
} as const;

// ---------------------------------------------------------------- room / station / board (apps/workshop/screens)
export const WS_ROOM = {
  /** Character walk speed, px/s. */
  walkSpeed: 520,
  /** Seconds between footstep sounds while walking, and the walk bob height (px). */
  stepSec: 0.27,
  bobPx: 12,
  /** Character height (px). */
  charH: 150,
  tallCharH: 108,
  tallRoom: {
    stationInset: 93,
    /** Station sign rows, filled top-down as stations unlock. */
    fullRows: [216, 376, 536, 696, 856],
    board: { x: 480, y: 975, w: 420, h: 164 },
    boardBuddy: { x: 783, y: 984 },
    characterHome: { x: 870, y: 1052 },
    model: { x: 480, groundY: 818, maxW: 566, maxH: 650 },
  },
  /** Side-view model scale in the room (before fitting into the model area) per layout. */
  modelScale: { wide: 1.5, tall: 0.95 },
  /** Largest dino room model may extend this fraction above its nominal height box. */
  dinoTopOverhang: 0.145,
  /** Room fit: how far below its floor anchor a model's silhouette may count (the rest overlaps the floor band). */
  modelBelowFloorPx: 20,
  /** Keep the tallest room silhouette this far below the pane edge and buttons. */
  modelTopClearancePx: 16,

  /** Station sign size per layout (px). */
  signSize: { wide: { w: 300, h: 170 }, tall: { w: 172, h: 144 } },
  /** Station screen: camera zoom tween, sparkle burst before returning to the room (ms), max total scale. */
  stationZoomMs: 550,
  stationConfirmMs: 650,
  stationMaxScale: 4.2,
  /** Bumpers station: empty world px kept beyond both bumpers, and the screen-side margin (px), so front AND rear show. */
  stationBumperPadPx: 70,
  stationBumperMarginPx: 90,
  /** Screen-space margin around the suspension preview, including room for idle bob. */
  stationSpringsMarginPx: 24,
  /** Keep the wheels visible while showing the springs behind them. */
  stationSpringsWheelAlpha: 0.4,
  /** Station screen swatches: swatch size (px) and gap between swatches per layout. */
  swatchSize: { wide: 250, tall: 190 },
  swatchGap: { wide: 40, tall: 25 },
  /** Strip: fraction of a neighbouring swatch left peeking beyond the selected one, and the edge-scroll tween (ms). */
  swatchPeek: 0.5,
  swatchScrollMs: 220,
  /** Board: detail font sizes tried from large to small (px). */
  detailFontsWide: [68, 64, 60, 56, 52, 48, 44, 40],
  detailFontsTall: [56, 52, 48, 44, 40],
  detailLineGap: 1.28,
  /** Text color of a remembered failure hint in the challenge detail (dark blue, high contrast on white). */
  hintText: 0x1d4e89,
} as const;

// ---------------------------------------------------------------- room element fx (apps/workshop/screens/room/elementFx.ts)
/**
 * Faery's equipped Element throws particles in the room itself (not just the station preview). Density is tuned
 * by a "count" slider: see elementFx.ts for the frequency-from-count formula this feeds.
 */
export const WS_ROOM_FX = {
  /** Fixed particle lifespan (ms) used for the count->frequency math; overrides each preset's own lifespan so the
   * same count slider value means the same on-screen density for every element. */
  lifespanMs: 900,
  /** Floor on ms between emissions, so a huge count can't flood the emitter every frame. */
  minFrequencyMs: 16,
  countDefault: 50,
  countMin: 10,
  countMax: 160,
  sizeDefault: 1,
  sizeMin: 0.4,
  sizeMax: 2.5,
  /** Admin-only tuning sliders in the room: anchored top-center, stacked, clear of the Back button and globe. */
  slider: { y1: 160, y2: 228, w: 420, h: 46 },
} as const;

// ---------------------------------------------------------------- element fx elsewhere (stations, board, runs)
/**
 * The equipped Element is meant to read as "hers" everywhere, not only in the room, so a quieter version of the
 * room stream follows her onto the other screens. Counts here feed the same count->frequency density math as
 * WS_ROOM_FX (see screens/room/elementFx.ts); they are deliberately far below WS_ROOM_FX.countDefault so the
 * particles stay background texture and never compete with the thing the screen is actually for.
 */
export const WS_ELEMENT_FX = {
  /**
   * Ambient wing motes on faery stations whose aspect is NOT song (song keeps its own louder head-anchored
   * preview — singing comes from her mouth, not her wings). Element used to share song's head-anchored path
   * too (playtest: "still on the head"); it now uses this same wing-anchored ambient count, just louder
   * (`elementStationCount`), the same pattern the Wand station already uses for its own tip sparkle.
   */
  stationCount: 16,
  /**
   * The Element station's own stronger wing-mote count (still wing-anchored, unlike Song's head-anchored
   * preview) — you're looking right at the element, so the "it's hers everywhere" accent is allowed to be the
   * main event here, same reasoning as `wandStationCount` below.
   */
  elementStationCount: 32,
  /** Ambient motes around the model on the challenge board. */
  boardCount: 12,
  /**
   * Ambient wing-mote count feeding the room's own wand-tip sparkle (`wandSparkleCount(roomWandCount)`,
   * screens/roomScreen.ts). Not the same as `boardCount`: the room is the main view (its wing stream already
   * runs louder, off the admin-tunable `WS_ROOM_FX.countDefault`), so the wand tip gets its own fixed base
   * rather than reusing the board's much quieter one.
   */
  roomWandCount: 30,
  /** Scale for both ambient cases: smaller than the room's, so they read as a background shimmer. */
  ambientSize: 0.7,
  /** Motes trailing her during a faery run, emitted from the trail anchor below/behind the rig. */
  runTrailCount: 22,
  runTrailSize: 0.8,
  /** One-off celebration puff of her element when a run is won. */
  winBurstCount: 30,
  winBurstSize: 1.35,
  /**
   * The Wand station gets its own stronger sparkle at the tip (still the ambient wand-sparkle code path,
   * `startElementFx` at `wandTipLocal`) instead of the usual `wandSparkleCount(stationCount)` — you're looking
   * right at the wand, so the "it's hers everywhere" accent is allowed to be the main event here.
   */
  wandStationCount: 26,

  // -- emission shape (shared by the room, the stations, the board and the run trail) --
  /**
   * Motes leave from BESIDE her, level with her wings, and never from in front of her body: a single centred
   * emitter reads as something shooting out of her chest. Two mirrored emitters at these offsets read as a wake
   * coming off the wings instead. Offsets are fractions of the rig's measured width/height, measured from the
   * ground anchor (so they scale with however the screen has fitted her). Also exposed as fractions on
   * `FX_ANCHORS.wingTip` in `art/faery/fit.ts` for anything that wants the anchor without the stream.
   */
  wingOffsetX: 0.34,
  wingOffsetY: 0.66,

  /**
   * MOTION PROFILE 1 — "launch + gravity" (the default): a mote is launched up and outward, then steady
   * positive gravity pulls it back down so it genuinely rises, arcs over, and falls before it dies. This is
   * the shape for the wing motes (here AND in the run's own wake, `run/common/side.ts`'s `startElementTrail` —
   * that file reads `arcSpeed`/`arcGravityY` straight off this object, so retuning them here also retunes the
   * run), the wand-tip sparkle (room/station/board only — the run's own wand accent deliberately keeps each
   * element's natural look instead, see that file's comment), and anything else on the room/stations/board
   * that isn't explicitly a "fall" effect below (see MOTION PROFILE 2).
   *
   * `arcGravityY` used to be -18 — NEGATIVE, so a mote drifted UP for its entire 1500ms life and never came
   * back down. The fix is not just flipping that sign: a mote also needs real upward momentum of its own
   * (`arcSpeed` raised from the original {26, 72}) before positive gravity reads as "it rose, then fell"
   * rather than "it just drifted sideways and sank". Kept gentle on purpose — "light, never impact"
   * (docs/FAERY.md) rules out anything that reads as a hard drop; audience is 5-9.
   */
  arcSpeed: { min: 46, max: 96 },
  arcGravityY: 70,
  /**
   * Direction for a single-point launch (the room/station/board wand-tip sparkle only). Phaser angles: 0 = +x
   * (right), 90 = down, 270 = up — mostly straight up with a little spread. The two-sided wing emitters use
   * `arcLeft`/`arcRight` below instead, since those also have to fan AWAY from the body, not just upward.
   */
  launchAngle: { min: 250, max: 290 },
  /** Each wing side arcs up and AWAY from the body, so the left emitter fans up-and-left and the right one
   * fans up-and-right, and neither aims across her torso (same angle convention as `launchAngle` above). */
  arcLeft: { min: 196, max: 250 },
  arcRight: { min: 290, max: 344 },
  /**
   * Motes live longer than the room default so the arc is actually legible as a trail rather than a twinkle.
   * The count->frequency density math uses whichever lifespan is in force, so raising this thins nothing out.
   */
  trailLifespanMs: 1500,
  /** Depth relative to the model rig: the trail sits BEHIND her, never over her face or her clothes. */
  behindDepthOffset: -2,

  /**
   * MOTION PROFILE 2 — "fall" (no upward launch at all): a steady downward drift with a gentle accelerating
   * pull, for the two effects that should never rise — Pixie Dust ("straight down like sand", per the
   * original brief) and the Lantern's light particles. `fallAngle` points straight down (90, Phaser's
   * convention above) with only a little spread, so it reads as drifting dust/light rather than one
   * mechanically straight column. Kept as gentle as the launch profile — "light, never impact".
   */
  fallAngle: { min: 83, max: 97 },
  fallSpeed: { min: 8, max: 22 },
  fallGravityY: 18,
  fallLifespanMs: 1300,

  // -- extra.pixieDust: gentle straight-down "sand" fall wherever the equipped Extra is shown live --
  pixieDustCount: 14,
  pixieDustSize: 0.8,

  // -- lantern: light particles coloured to the equipped lantern --
  /** Raised from 16 (playtest: "not visible at all") and now also shown live in the room, not only the
   * station preview, matching how Pixie Dust already works. */
  lanternLightCount: 24,
  /** "Smaller but thicker" (playtest): a smaller, solid, fully-opaque dot reads as a denser mote than the
   * old hollow/spinning star did at a bigger size. See `startLanternLightFx` (screens/room/elementFx.ts),
   * which now draws the 'glow' kind (run/common/fx.ts) instead of 'sparkle'. */
  lanternLightSize: 0.6,
  /**
   * Loosely matches each lantern's own glow colour in `art/faery/accessories.ts`'s `LIGHTS` table (that map
   * isn't exported, and this package doesn't own that file, so the tints are duplicated here rather than
   * imported — they only need to read as "about the right colour" next to the lantern, not match exactly).
   */
  lanternGlowTint: {
    'lantern.glowMoss': 0xa2d473,
    'lantern.moonBeam': 0xc9d0ff,
    'lantern.starlight': 0xffe596,
    'lantern.sunrise': 0xffc06a,
  } as Record<string, number>,
} as const;

// ---------------------------------------------------------------- particle quality (admin device setting)
/**
 * Grown-up-only device setting (admin screen, `shell/admin/AdminScene.ts`; stored via
 * `shell/particleQuality.ts`, not `DeviceSave` — see that file's module doc for why) that thins or disables
 * every ambient Faery particle stream above: room, stations, board, pixie dust, lantern light, song notes.
 * 'normal' leaves every count in this file unchanged; 'off' stops emitters starting at all; 'light' uses this
 * fraction of whatever count the call site would otherwise use.
 */
export const WS_PARTICLE_QUALITY = {
  lightScale: 1 / 3,
  /**
   * Lifespan multiplier per quality setting (playtest: "make it more cool" — at normal, particles should
   * live longer than they used to, not just the same baseline). Applied on top of (not instead of) the
   * count scaling above, via `qualityScaledLifespan` (shell/particleQuality.ts). 'off' is moot: no emitter
   * starts at all, so nothing reads this. A stream's frequency is derived from the SAME scaled lifespan it
   * emits with (lifespan / count), so scaling this up thins emission just enough to keep the same steady
   * on-screen particle count while each one lingers and travels further — more visible trail, not more
   * clutter. 'light' trims a little further than 'normal' leaves it, on top of its count thinning.
   */
  lifespanScale: { normal: 1.4, light: 0.85, off: 1 } as Record<'normal' | 'light' | 'off', number>,
} as const;

// ---------------------------------------------------------------- song ambience (apps/workshop/art/faery/songArt.ts)
/**
 * Floating notes/hearts (and her song's own theme symbol) drifting around her in the workshop room. Moved
 * here from songArt.ts per that file's own TODO once this package's scope grew to include config.ts.
 *
 * Playtest (2026-12-17): the room felt sparse and monotonous, and rarely showed the topic symbol. Density
 * target is about 2 spawns/sec (`spawnIntervalMs` jittered by `spawnJitterMs` — real variance, not a metronome),
 * and each spawn is independently rolled generic-vs-theme (`themeChance`) rather than cycling, so the mix
 * genuinely varies run to run while still landing close to half and half.
 */
export const WS_SONG_FX = {
  /** Average ms between spawns (generic note/heart or theme symbol, combined) — ~2/sec. */
  spawnIntervalMs: 500,
  /** +/- jitter applied to spawnIntervalMs so the cadence doesn't feel like a fixed tick. */
  spawnJitterMs: 220,
  /** Chance a given spawn is the song's own theme symbol rather than a generic note/heart. */
  themeChance: 0.5,
  /** Baked size (px) for the floating theme-symbol texture: smaller than the station swatch icon, so it
   * reads as ambient decoration drifting past rather than a sign to read. */
  symbolBakeSize: 56,
  /** Display scale for the theme symbol at the moment it appears; it shrinks slightly as it rises/fades. */
  startScale: 0.85,
  endScale: 0.55,
  /** How far the theme symbol drifts up, and how long it takes once it appears (ms; scaled further by the
   * particle-quality longevity setting, see `qualityScaledLifespan`). */
  risePx: 100,
  lifeMs: 1500,
  /** Horizontal spread either side of the anchor (design px) a spawn may land at, picked fresh each time. */
  spreadX: 70,
} as const;

// ---------------------------------------------------------------- faery Friend (companion creature)
/**
 * The Friend is a small companion creature that orbits the faery. It must be visible WHILE you are choosing
 * one — the previous behaviour only showed it after you left the select screen, which made the choice feel
 * like it did nothing. The orbit maths lives in screens/room/buddyFlight.ts (BUDDY_ORBIT).
 */
export const WS_FRIEND = {
  /** Creature size as a fraction of the fitted rig height, so it scales with however the screen framed her. */
  sizeOfRig: 0.22,
  /** Orbit centre height as a fraction of the fitted rig height above the ground anchor (chest/wing level). */
  centreOfRig: 0.55,
  /** The idle orbit loop itself (maths in screens/room/buddyFlight.ts). */
  orbit: {
    /** Ellipse half-size around the owner anchor, px. */
    radiusX: 150,
    radiusY: 56,
    /** The ellipse's centre sits this far above the owner anchor, so even its lowest point clears a face drawn
     *  at the anchor's height. */
    liftPx: 46,
    /** Base angular speed, degrees/second. */
    speedDegPerSec: 54,
    /** Half-width (degrees either side of `facing`'s direction) of the arc in front of the owner that counts as
     *  "passing the face": the creature hurries through it instead of lingering in front of her. */
    frontArcDeg: 55,
    /** Angular speed multiplier while inside the front arc. */
    frontSpeedMul: 2.3,
    /** Maximum heading change per second: caps how fast the displayed tilt can re-aim, so turns ease rather
     *  than snap even when the target direction changes abruptly. */
    turnRateDegPerSec: 300,
  },
  /** Ground pacing for grounded/hopping creatures (Squirrel, Frog) in the Friend selection menu: walk/hop at floor
   *  level instead of flying the aerial orbit above. Only the menu preview uses this - the room's travelling friend
   *  always flies between stations regardless of this tag. */
  ground: {
    /** How far either side of the owner anchor the walk ranges, px. */
    rangePx: 110,
    /** Walking speed, px/second. */
    speedPxPerSec: 70,
  },
  /** Hopping motion for grounded creatures that hop rather than fly (Squirrel, Frog). */
  hop: {
    /** Peak hop height in px above ground, per creature. Frog hops higher/slower; Squirrel bounces quicker. */
    risePerCreature: { 'friend.squirrel': 42, 'friend.frog': 56 } as Record<string, number>,
    /** Full hop cycle duration in ms, per creature. */
    durationPerCreature: { 'friend.squirrel': 1200, 'friend.frog': 1800 } as Record<string, number>,
    /** Phase timings within the hop cycle (0..1): when crouch→flight, flight→land, land→pause end. */
    phaseTiming: { crouchEnd: 0.16, landStart: 0.65, pauseStart: 0.85 } as const,
    /** Squash/stretch magnitudes during phases. */
    squash: { crouchDepth: 0.08, crouch: 0.19, flight: 0.1, landing: 0.18 } as const,
    /** Hopping creatures stay mostly centered: horizontal speed is reduced to this fraction of walk speed. */
    speedMul: 0.3,
    /** Hopping creatures reverse at this fraction of the walk range, so they stay near center. */
    rangeMul: 0.8,
  },
  /** Depth either side of the faery rig's own depth (100) for a friend that may pass in front of or behind her;
   *  see `friendDepth` in screens/room/buddyFlight.ts. */
  depth: { front: 110, behind: 90 },
  /**
   * Keeps the Friend's on-screen size close to constant while it's orbiting/pacing (see `mountFriendOrbit` in
   * screens/room/buddyDisplay.ts). Several cosmetic scale effects multiply together there: the shared idle
   * "breathing" pulse (`buddyPulse`, +/-13%) and the turn-skew squash played on a facing flip (shared
   * `BUDDY_TURN.minScaleX` = 0.4 - fine for a single "whoosh" turn mid-travel, far too strong repeated every
   * time the creature crosses the front of the orbit or reverses on the ground). Unclamped, that let the
   * creature's width swing from ~35% to ~113% of its base size - it read as "growing and shrinking", not
   * "breathing" or "turning". `pulseDamp` keeps a milder breathing pulse (fraction of the shared pulse's own
   * amplitude kept); `turnMinScaleX` is a shallower squash floor used ONLY for the orbit/pace's own turn (the
   * point-to-point travel between stations, `flyBuddy`'s `BUDDY_TURN.minScaleX`, is untouched so it keeps its
   * current look); `minMul`/`maxMul` clamp the FINAL combined multiplier (pulse * squash) as a safety net. The
   * hop's own squash/stretch (`hop.squash` above) is intentionally NOT damped here - that's meant to read as a
   * hop, not "breathing".
   */
  scale: { pulseDamp: 0.45, turnMinScaleX: 0.9, minMul: 0.85, maxMul: 1.15 },
} as const;

// ---------------------------------------------------------------- faery song cues (apps/workshop/audio)
/**
 * Each Faery Song is a short rendered cue, not just an icon: previewing a song on its station plays it, and the
 * equipped song plays as a flourish on a win. Kept short so repeated previews never feel like a wait.
 */
export const WS_SONG_AUDIO = {
  /** Upper bound for a single song cue; the render script should stay under this. */
  maxMs: 2600,
  /** Gap enforced between two previews of the same song, so mashing the arrows can't stack voices. */
  retriggerMs: 240,
  previewVolume: 0.9,
  winVolume: 1,
} as const;

// ---------------------------------------------------------------- results (apps/workshop/screens)
export const WS_RESULTS = {
  /** Neutral colors for unreached checks at full opacity. */
  unreachedText: 0x30394e,
  unreachedBadge: 0xdddddd,
} as const;

// ---------------------------------------------------------------- runs (apps/workshop/run)
export const WS_RUN = {
  /** Timing shared by the short, one-part practice scenes. */
  practice: { approachMs: 1350, actionMs: 1650, reactionMs: 450, holdMs: 1250, cutMs: 180 },
  funRun: { enterMs: 1000, bumpsMs: 1200, rampMs: 400, hopMs: 900, splashMs: 1200, finishMs: 850, cheerMs: 1250 },
  thornHedge: {
    approachMs: 1500, riseMs: 950, crossMs: 1050, landMs: 850,
    pushMs: 1900, recoilMs: 700, finishMs: 900,
    canopyHeight: [255, 335, 410], thicketWidth: [290, 385],
  },
  faeryWand: {
    chargeMs: 420, flightMs: 560, haloMs: 340,
    frozenDoor: {
      approachMs: 1550, meltMs: 1500, fizzleMs: 700, openMs: 620, enterMs: 1050,
      iceWidth: [250, 300, 355], iceHeight: [295, 335, 385],
    },
    mouseDoor: { approachMs: 1450, reactionMs: 550, shrinkMs: 1050, enterMs: 1200 },
  },
  palaceBall: {
    hurryMs: 2180, lateMs: 2550, approachMs: 1370, danceMs: 1720, curtseyMs: 820,
    fittingMs: 860, lightMs: 420, lateHoldMs: 580,
  },
  /** Target length of one stage animation, seconds (keep runs short so kids retry a lot). */
  stageSec: 7,
  /** Fake camera roll between side and top views, seconds. */
  viewRollSec: 0.7,
  /** Quick wipe between two stages with the same view, seconds. */
  wipeSec: 0.45,
  /** How long a failure gag is held at the end, ms. */
  failHoldMs: 1500,
  /** Pause after a success celebration before the car leaves, ms. */
  winHoldMs: 700,
  /** Fixed physics step (cosmetic physics only; never decides pass/fail). */
  physicsHz: 60,
  /** Success coast: a car still rolling when the cheer starts decelerates smoothly (min speed to bother, max speed, max duration ms). */
  coastMinSpeed: 60,
  coastMaxSpeed: 900,
  coastMaxMs: 1100,
  hill: {
    slope: [0.32, 0.52, 0.74],
    climbMs: 2900,
    stallProgress: [0.62, 0.54, 0.46],
  },
  snow: {
    length: [500, 690, 880],
    depth: [45, 76, 108],
    sink: [16, 29, 43],
    sprayMs: [90, 68, 50],
  },
  lowBridge: {
    clearance: [45, 31, 18],
    overlap: [19, 30, 42],
    length: [470, 510, 550],
  },
  wobbly: {
    span: [750, 840, 930],
    restSag: [18, 32, 50],
    passSag: [32, 46, 60],
    failSag: [96, 132, 160],
  },
  narrow: {
    clearance: [38, 16],
    overlap: [20, 38],
    length: [94, 130],
  },
  parade: {
    colors: ['#e8434a', '#2fb84f', 'rainbow'],
    approachMs: 1950,
    processionMs: 2250,
    judges: [1, 2, 3],
  },
  river: {
    width: [725, 1130],
    crossingMs: [2600, 3270],
    approachMs: 1850,
    floatDepth: 34,
    bob: [8, 13],
  },
  beach: {
    distance: [3450, 4700, 6200],
    cruiseMs: 3450,
    fuelLeft: [0.28, 0.21, 0.14],
    shortfall: [360, 470, 575],
  },
  night: {
    campsites: [2, 3],
    quietMs: [2500, 3000],
    hideApproachMs: 2320,
    combinedHideApproachMs: 700,
    beamMs: 1780,
    shadowAlpha: 0.62,
  },
  fog: {
    approachMs: 2050,
    stopGap: 155,
    crossingMs: 1550,
    duckIntervalMs: 260,
    dullAlpha: 0.62,
  },
  jump: {
    gap: [520, 760, 1060],
    rampHeight: [130, 185, 240],
    runUpMs: 1950,
    flightMs: [1160, 1310, 1460],
    landingBounce: [27, 42, 56],
  },
  rocks: {
    count: [2, 3, 4],
    rockHeight: [48, 63, 79],
    boulderHeight: [122, 164],
    logLength: [300, 420],
    logHeight: [106, 156],
    actionMs: 4800,
  },
  turn: {
    radius: [150, 135, 112],
    roadWidth: [210, 196, 178],
    slideMs: 1250,
    driveMs: [4400, 4650, 4900],
  },
  mud: {
    width: [500, 690, 900],
    depth: [96, 128, 174],
    gripSink: [12, 21, 31],
    slipSink: [48, 68, 91],
    pullWidth: [530, 680],
    tractorScale: [0.95, 1.22],
    actionMs: 5100,
  },
  delivery: {
    boxes: [4, 6, 8],
    boxScale: 0.74,
    slope: 0.48,
    stallProgress: 0.46,
    actionMs: 5100,
  },
} as const;

// ---------------------------------------------------------------- art (apps/workshop/art)
export const WS_ART = {
  /** Side-view model height in the room at scale 1 (medium size), px. */
  modelSideH: 300,
  /** Art reviewer: body opacity on the springs sheet so the springs show through. */
  reviewSpringsBodyAlpha: 0.35,
  /** Art reviewer: wheel opacity on the springs sheet so springs behind the wheels show. */
  reviewSpringsWheelAlpha: 0.4,
  /** Extra ride height of the race car body over its wheels (side view), px; springs lengthen to match. */
  raceRideRaise: 9,
  /** Smallest visible gap (px) between the tire top and the body's lower edge, so the coil shows (the ride raise grows to fit big tires). */
  raceSpringGapMin: 24,
} as const;

// ---------------------------------------------------------------- audio (apps/workshop/audio)
export const WS_AUDIO = {
  musicVolume: 0.5,
  /** Workshop-room beds by workshop. */
  sceneMusic: { race: 'raceShop', dino: 'dinoLab' },
  /** Challenge-run cues by workshop. */
  runMusic: { race: 'raceRun', dino: 'dinoRun' },
  sfxVolume: 0.8,
  /** Music crossfade between tracks, seconds. */
  musicFadeSec: 0.65,
  /** Music level (fraction) while a sting plays, and the ramps around it. */
  duckLevel: 0.25,
  duckAttackSec: 0.08,
  duckReleaseSec: 0.6,
  /** Polyphony limits for one-shot sfx. */
  maxVoicesPerSfx: 4,
  maxVoicesTotal: 16,
  /** Ignore the same sfx retriggered within this many seconds. */
  minReplayGapSec: 0.03,
  /** Ground contacts follow the walk and run bob cycles in the dino rig. */
  dinoStepMs: { walk: 380, run: 210 },
} as const;

// ---------------------------------------------------------------- fog look (apps/workshop/run/common/fogFx.ts)
export const WS_FOG = {
  /** Default look without a `&fog=a|b|c|d` dev query: a = drifting bands, b = depth haze, c = patchy clouds, d = mix. */
  defaultLook: 'd',
  /** Strength multiplier when the car is bright (pass) vs dull (fail, the fog swallows it). */
  brightMul: 0.8,
  dullMul: 1.25,
  /** Drifting band layers (far to near): drift speed px/s, alpha, vertical centre as screen fraction. */
  bands: { layers: 3, speed: [10, 20, 34], alpha: [0.2, 0.28, 0.34], yFrac: [0.58, 0.72, 0.86] },
  /** Depth haze: alpha at the top and at the horizon, where the clear zone starts (gradient fraction). */
  haze: { top: 0.55, horizon: 0.72, clearFrom: 0.8, color: '#e6ecf0' },
  /** Patchy clouds: count, alpha, drift speed px/s, scale range. */
  clouds: { count: 6, alpha: 0.5, speed: [24, 48], scale: [1.6, 2.8] },
  /** Dull car alpha in the fog fail (fades but stays findable). */
  dullCarAlpha: 0.42,
} as const;

// ---------------------------------------------------------------- faery-fx
export const WS_FAERY_FX = {
  success: { count: 4, scale: { start: 0.45, end: 0 }, speed: { min: 35, max: 85 }, elementCount: 4, elementScale: 0.45, birthdayCount: 4 },
  birthday: {
    beatMs: 3000,
    travelDistance: 0.17,
    climbHeight: 0.19,
    failedClimbFraction: 0.28,
    bobHeight: 0.025,
    actionAt: 0.58,
    reactionAt: 0.78,
    failRetreat: 0.10,
    motifPulse: 0.10,
    motifFailPulse: 0.06,
    swayDegrees: 8,
    effectTravelMs: 380,
    effectOrbRadius: 12,
    effectSpeedMin: 80,
    effectSpeedMax: 200,
  },
  windPushMs: 900,
  windPushDistance: 120,
  lanternSpring: 45,
  lanternDamping: 12,
  lanternMaxLag: 70,
} as const;
