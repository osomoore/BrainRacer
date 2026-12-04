/** Tunables for the JBQ Garden's day-based plant care. */
export const GARDEN = {
  mapPlantScale: {10:.5,20:1,30:2},
  debugSlider: {width:320, height:18, knob:30, gap:12, labelSize:40, compactLabelSize:20, track:0x254535, border:0x739567, knobColor:0xe9b965},
  /** Visual treatment for the selected region in the map. */
  regionGhosting: {
    alpha: 0.4,
    /** Multiplier for outline color saturation; 1 keeps the configured palette unchanged. */
    outlineVibrancy: 1,
    fadeMs: 360,
    overlayAlpha: 0.58,
    overlayDepthOffset: 50,
    outlines: {
      10: {color:'#3dff7a',width:2},
      20: {color:'#ffc400',width:3},
      30: {color:'#ff3b5c',width:4},
      plaza: {color:'#f4f0dc',width:3},
      land: {color:'#fff1a8',width:1},
    },
  },
  /** Number of distinct other questions required before a question can be retried. */
  cooldownOtherQuestions: 3,
  /** Plants may start declining after this many days without care. */
  wiltAfterDays: 3,
  /** Per-day wilt chance before the garden-size modifier. */
  wiltChance: 0.1,
  /** Chance halves after this many cultivated plants, with a floor for large gardens. */
  wiltChanceFloor: 0.004,
  wiltPlantsPerHalving: 48,
  maxWiltsPerDay: 20,
  /** Seeds ripen after this many separate-day waterings of a mature plant. */
  matureWateringsForSeed: 2,
  seedColors: [0xe56a68, 0xf2ba45, 0x63b878, 0x65a9dc, 0xa77bd1] as readonly number[],
  /** Healthy states that count toward region completion. */
  healthyStates: ['seedling', 'young', 'mature'] as readonly string[],
  /**
   * Dev-mode maturity chain (Settings → Dev mode → Advance/Decrease maturity).
   * `wilting` is deliberately excluded: it is a side-branch, not a growth stage.
   */
  devMaturityChain: ['wild', 'seedling', 'young', 'mature'] as readonly string[],
  /**
   * Right-hand detail dock. It meets the top, bottom and right screen edges; the map camera gets
   * the rest of the canvas as its viewport, so these numbers decide both at once.
   */
  dockMinWidth: 300,
  dockMaxWidth: 460,
  dockWidthFraction: 0.32,
  /** Sparkle-edge highlight marking a question tile open this week (border twinkle, not a flag). */
  sparkleSize: 13,
  sparkleScale: 1,
  sparkleMinAlpha: 0.3,
  sparkleMaxAlpha: 1,
  sparkleMinDurationMs: 650,
  sparkleMaxDurationMs: 1100,
} as const;
