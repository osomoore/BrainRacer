import type { FaeryView } from './lineupParts';

export const EXTRA_ART_ANCHOR = {
  front: { x: -56, y: 119 },
  side: { x: -48, y: 114 },
} satisfies Record<FaeryView, { x: number; y: number }>;

export const OFFHAND = {
  front: EXTRA_ART_ANCHOR.front,
  side: { x: 55, y: 91 },
} satisfies Record<FaeryView, { x: number; y: number }>;

export const PROFILE_WAND_GRIP = {
  drawn: { x: 58, y: 92 },
  leftHand: { x: 34, y: 67 },
};

export const LANTERN_BODY = {
  front: { x: 38, y: 108 },
  side: { x: 30, y: 106 },
} satisfies Record<FaeryView, { x: number; y: number }>;

/**
 * The lantern floats beside the faery instead of hanging from her hand, which leaves the off hand to the Extra.
 * In profile the light drifts ahead of her so it reads as showing the way.
 */
export const LANTERN_FLOAT = {
  front: { x: 118, y: -14 },
  side: { x: 116, y: -40 },
} satisfies Record<FaeryView, { x: number; y: number }>;

/**
 * Hung this far under its float point. A long drop with a small angle is what makes the sway read as a gentle
 * drift: the lantern travels a wide arc while barely tilting.
 */
export const LANTERN_FLOAT_DROP = 44;

/**
 * The wand's star centre, as an offset from wherever the wand part was placed. In `lineupParts` every wand
 * draws its shaft to `(grip + 44, 48)` with `grip` 81 front / 58 side, and the part's origin is `(185, 48)` —
 * so these are those points less the origin. All six wands share the shaft, so one anchor per view is enough.
 */
export const WAND_TIP = {
  front: { x: 81 + 44 - 185, y: 0 },
  side: { x: 58 + 44 - 185, y: 0 },
} satisfies Record<FaeryView, { x: number; y: number }>;

/** The soft aura that sits over her chest when an element is equipped. */
export const ELEMENT_GLOW = {
  front: { x: 0, y: 96 },
  side: { x: 4, y: 96 },
} satisfies Record<FaeryView, { x: number; y: number }>;
export const LANTERN_BODY_TOP = -22;
export const LANTERN_CROP_TOP = -24;

interface HatFit {
  scale: number;
  seatY: number;
  hairCut: number;
}

export const HAT_DROP = 4;

/** Resize about the brim so the cap still sits at the same height on the brow. */
export const HAT_FIT: Readonly<Record<string, HatFit>> = {
  'head.leafBonnet': { scale: 0.79, seatY: -66, hairCut: -91 },
  'head.woolenCap': { scale: 0.78, seatY: -69, hairCut: -90 },
  'head.pointyHat': { scale: 0.75, seatY: -68, hairCut: -73 },
  'head.helmet': { scale: 0.79, seatY: -69, hairCut: -89 },
};
