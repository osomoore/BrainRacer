/** Tunables for the JBQ Garden's day-based plant care. */
export const GARDEN = {
  musicVolume: .85,
  volumeStep: 5,
  wateringSprinkle: { durationMs: 900, swapFraction: 0.7, dropCount: 14, dropSize: 5, fallFraction: 0.35 },
  plazaFeatureAnchor: { artFootY:57, groundY:8 },
  mapPlantScale: {10:.5,20:1,30:2},
  debugSlider: {width:320, height:18, knob:30, gap:12, labelSize:40, compactLabelSize:20, track:0x254535, border:0x739567, knobColor:0xe9b965},
  /** Visual treatment for the selected region in the map. */
  regionGhosting: {
    alpha: 0.4,
    /** Vibrancy of the outline colors; below 1 washes them out, above 1 pushes toward pure hue. */
    outlineVibrancy: 2,
    fadeMs: 360,
    overlayAlpha: 0.58,
    overlayDepthOffset: 50,
    /**
     * `scale` shrinks the drawn hex inside its tile. The feature (plaza) hex is deliberately small
     * and grey so it reads as not-a-question among the coloured question outlines around it; grey
     * has no saturation, so vibrancy leaves it alone however far the slider goes.
     */
    outlines: {
      10: {color:'#3dff7a',width:2,scale:1},
      20: {color:'#ffc400',width:3,scale:1},
      30: {color:'#ff3b5c',width:4,scale:1},
      plaza: {color:'#c4c4c4',width:2,scale:.58},
      land: {color:'#fff1a8',width:1,scale:1},
    },
  },
  /** Number of distinct other questions required before a question can be retried. */
  cooldownOtherQuestions: 3,
  /** Plants may start declining after this many days without care. */
  wiltAfterDays: 3,
  /** Fraction of cultivated plants that wilt each day, bounded by the daily minimum and maximum. */
  dailyWiltFraction: 0.2,
  minWiltsPerDay: 5,
  maxWiltsPerDay: 30,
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
  /** Shared right dock geometry; dimensions scale from screen height for projector readability. */
  dockLayout: {
    edgePadding: 24,
    closeSizeFraction: 0.06,
    actionSizeFraction: 0.078,
    actionWidthFactor: 1.65,
    headerHeightFraction: 0.11,
    summaryHeightFraction: 0.13,
    instructionHeightFraction: 0.06,
    footerHeightFraction: 0.08,
    minControlSize: 46,
    maxControlSize: 92,
    mobileActionMinSize: 48,
  },
  /** World-space question and answer spacing; allocation uses Phaser-measured text heights. */
  questionLayout: {
    edgePadding: 24,
    gap: 24,
  },
  /** Height-based world chrome controls in the upper-left and (in dev mode) lower-right. */
  worldControls: {
    edgePadding: 18,
    mobileEdgePadding: 3,
    mainSizeFraction: 0.065,
    devSizeFraction: 0.05,
    mainGap: 6,
    devGap: 6,
    minControlSize: 48,
    navSize: 48,
    mobileNavSize: 40,
    navGap: 8,
    mobileNavGap: 4,
  },
  /** Sparkle-edge highlight marking a question tile open this week (border twinkle, not a flag). */
  sparkleSize: 13,
  sparkleScale: 1,
  sparkleMinAlpha: 0.3,
  sparkleMaxAlpha: 1,
  sparkleMinDurationMs: 650,
  sparkleMaxDurationMs: 1100,
} as const;
