import type { FaeryView } from './lineupParts';
import { POINTY_HAT, WORN_HAT_PROFILE_X } from './config';
import { pointyHatCrownAt } from './pointyHatShape';

/**
 * The composite's root is placed at y = -FAERY_GROUND, so composite-local y=0 sits 261 design-units ABOVE her
 * feet (ground anchor). Conversion: `y_groundRelative = y_compositeLocal - FAERY_GROUND`.
 *
 * Every anchor constant in this file is in composite-local space. Consumers split into two camps:
 * - CORRECT: they subtract FAERY_GROUND (runRig.ts, dev scenes)
 * - WRONG: they do NOT subtract it (the three screens: stationScreen, boardScreen, roomScreen)
 *
 * The fix wires EVERY anchor lookup through `*Local` helpers in elementFx.ts that do the subtraction,
 * making the convention explicit so it cannot be re-broken.
 */
export const FAERY_GROUND = 261;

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

/**
 * Where effects come FROM. These are not drawing offsets — the rigs expose them through `anchor()` so
 * particles and notes leave the right part of her instead of her centre.
 *
 * `mouth` is where singing comes from, and sits on the lower third of the head (the head art is 396 tall
 * with its neck at 380, drawn at `HEAD_SCALE`, so the face spans roughly 122 design units above the neck).
 * In profile it steps forward because she faces +x.
 *
 * `wingTip` is a fraction of the rig's own box rather than a fixed point, matching how `wingAnchors()` has
 * always placed the element trail (`WS_ELEMENT_FX.wingOffsetX/Y`). Keeping the same fractions means asking
 * for the anchor reproduces today's position, so callers can move to it without changing the look first.
 */
export const FX_ANCHORS = {
  mouth: {
    front: { x: 0, y: -300 },
    side: { x: 16, y: -300 },
  } satisfies Record<FaeryView, { x: number; y: number }>,
  wingTip: { fracX: 0.34, fracY: 0.66 },
};

/**
 * The furthest reach of each wings variant's own silhouette, read directly off its drawn path geometry (the
 * outer lobe's farthest anchor point) in `lineupParts.ts`'s `wings`/`dragonfly` draws and `wornParts.ts`'s
 * `wornWings` draws. Design-local coordinates — the same frame those `draw()` functions use internally,
 * before `composite.ts` places the wing pivot. `wingTipPoints` below converts to root-local space.
 *
 * `front` is the un-mirrored (positive-x) wing's tip; every wings draw mirrors this across x=0 for the other
 * side (`lineupParts`'s `wings`/`dragonfly` bake both copies, mirrored, into one front texture; `wornWings`
 * draws only the positive-x copy for front). `side` is authored separately for `wings.leaf`/`wings.dragonfly`
 * (their own profile silhouette, not a mirror of front) because those two have dedicated side-view path data;
 * the other three share one drawn shape between views (see each draw function's `direction` loop) and so
 * mirror `front` for their `side` entry.
 */
const WING_TIP_SHAPE: Readonly<Record<string, { front: { x: number; y: number }; side: { x: number; y: number } }>> = {
  'wings.leaf': { front: { x: 155, y: -24 }, side: { x: -150, y: -26 } },
  'wings.dragonfly': { front: { x: 173, y: -24 }, side: { x: -174, y: -11 } },
  'wings.butterfly': { front: { x: 157, y: -15 }, side: { x: -157, y: -15 } },
  'wings.feathery': { front: { x: 163, y: 3 }, side: { x: -163, y: 3 } },
  'wings.beetle': { front: { x: 132, y: 4 }, side: { x: -132, y: 4 } },
};

/**
 * `composite.ts`'s `createFaeryComposite` always places the wing pivot the same way regardless of view
 * (`scene.add.container(wingX, 43)` holding `partImage(scene, wings, -wingX, -56)`): a design-local point
 * `(px, py)` in any wings `draw()` always ends up at root-local `(px, py - 13)` — the `wingX` term cancels
 * between the pivot and the image offset.
 */
const WING_PIVOT_Y = -13;

/**
 * Real per-variant, per-view wingtip point(s), in the same root-local space as `FX_ANCHORS`/`wingAnchors()`.
 * Unlike `FX_ANCHORS.wingTip` (a fixed fraction of `FAERY_BUILDER_BOUNDS`, sized for the largest wings and so
 * identical for every variant), this reads the actual drawn geometry per wings id, so a small pair of wings
 * gets a tip closer to her back and a large pair gets one further out.
 *
 * Front returns both tips (mirrored across x = 0, since both wings are visible face-on). Side returns only
 * the one near tip — in profile the far wing is not separately modelled (every wings `draw()` emits a single
 * profile silhouette), so there is only one point to emit.
 */
export function wingTipPoints(variantId: string, view: FaeryView): readonly { x: number; y: number }[] {
  const shape = WING_TIP_SHAPE[variantId] ?? WING_TIP_SHAPE['wings.leaf'];
  if (view === 'side') {
    const { x, y } = shape.side;
    return [{ x, y: y + WING_PIVOT_Y }];
  }
  const { x, y } = shape.front;
  const ry = y + WING_PIVOT_Y;
  return [{ x: -x, y: ry }, { x, y: ry }];
}

export const LANTERN_BODY = {
  front: { x: 38, y: 108 },
  side: { x: 30, y: 106 },
} satisfies Record<FaeryView, { x: number; y: number }>;

/**
 * The lantern floats beside the faery instead of hanging from her hand, which leaves the off hand to the Extra.
 * In profile the light drifts ahead of her so it reads as showing the way.
 *
 * x was moved out from its original {118, -14} / {116, -40} after it was found to sit on top of the wand's star
 * (see `wandReachBox` / `lanternFloatBox` below, and their test: the old front box overlapped the wand's by
 * about 35 design units in x and 51 in y; profile overlapped by about 5 in x and 51 in y). The new x
 * clears the wand's worst-case reach across all six wand looks (the sparkle look's small accent spark is the
 * widest) with margin: front by 2 design units, profile by 17. Front has little slack left before
 * `FAERY_BUILDER_BOUNDS.width` (390, i.e. ±195 from center) — see that constant's doc for why bounds don't
 * auto-grow with this one — profile has plenty (used to push it further ahead, per the "showing the way" intent
 * above, rather than just enough to clear). y is unchanged in both views.
 */
export const LANTERN_FLOAT = {
  front: { x: 170, y: -14 },
  side: { x: 138, y: -40 },
} satisfies Record<FaeryView, { x: number; y: number }>;

/**
 * Hung this far under its float point. A long drop with a small angle is what makes the sway read as a gentle
 * drift: the lantern travels a wide arc while barely tilting.
 */
export const LANTERN_FLOAT_DROP = 44;

/**
 * The wand's star centre, as an offset from wherever the wand part was placed. In `lineupParts` every wand
 * draws its shaft to `(grip + 44, 48)` with `grip` 81 front / 58 side — that point IS the offset (translate and
 * the part's own origin fraction cancel exactly; confirmed by placing a marker at this point against a
 * screenshot of the rendered star, see the lantern/wand fit work). All six wands share the shaft, so one anchor
 * per view is enough.
 *
 * (This previously subtracted the part's origin `(185, 48)` a second time, which put the front mote on her
 * face and the profile mote well behind her shoulder — never visually caught because the mote only renders
 * with an element equipped. `wandTipLocal` in `screens/room/elementFx.ts` composes its own result from this
 * constant and now lands exactly on the star too.)
 */
export const WAND_TIP = {
  front: { x: 81 + 44, y: 48 },
  side: { x: 58 + 44, y: 48 },
} satisfies Record<FaeryView, { x: number; y: number }>;

export interface Box { minX: number; maxX: number; minY: number; maxY: number }

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

/** Gap between two boxes on whichever axis separates them (negative when they overlap on both axes). */
export function boxClearance(a: Box, b: Box): number {
  const xGap = Math.max(a.minX, b.minX) < Math.min(a.maxX, b.maxX) ? -Infinity : Math.max(b.minX - a.maxX, a.minX - b.maxX);
  const yGap = Math.max(a.minY, b.minY) < Math.min(a.maxY, b.maxY) ? -Infinity : Math.max(b.minY - a.maxY, a.minY - b.maxY);
  return Math.max(xGap, yGap);
}

/**
 * The wand's visible reach (shaft + star), in root-local coordinates, conservative across all six wand looks
 * (`lineupParts.ts`'s `drawWand`): the shaft runs from `(grip - 12, 103)` to `(tip, 48)` (padded ~5 design
 * units for its 9px outline); the star shapes vary by look but the widest points, across all six, are
 * `tip - 17` (disenchant/enchant) to `tip + 26` (sparkle's small accent spark) in x and `27` to `67` in y.
 * Front is placed at the root directly; profile's wand sits inside `attachProfileWand`'s grip container at
 * `PROFILE_WAND_GRIP.leftHand - PROFILE_WAND_GRIP.drawn`, so that offset is added for the side view.
 */
export function wandReachBox(view: FaeryView): Box {
  const grip = view === 'front' ? 81 : 58;
  const tip = grip + 44;
  const place = view === 'front'
    ? { x: 0, y: 0 }
    : { x: PROFILE_WAND_GRIP.leftHand.x - PROFILE_WAND_GRIP.drawn.x, y: PROFILE_WAND_GRIP.leftHand.y - PROFILE_WAND_GRIP.drawn.y };
  return { minX: place.x + grip - 17, maxX: place.x + tip + 26, minY: place.y + 27, maxY: place.y + 103 + 5 };
}

/**
 * The lantern's visible (cropped) box once floating, in root-local coordinates. Tight to the drawn art in
 * `accessories.ts`'s `wornLanterns` (handle loop + frame + glass, union over all four lanterns, padded ~3 for
 * line width), not the much larger painted-art canvas (`LANTERN` bounds in `accessories.ts`, kept generous for
 * the AI-art paint step). In the frame drawn there, before any crop: x in [-17, 18], y in [-41, 27] relative to
 * the `LANTERN_BODY` translate point. `attachLantern` cancels `LANTERN_BODY` exactly (it places the part at
 * `-body.x` / `drop - top - body.y`, and the body offset and the part's own origin fraction cancel the same
 * way `WAND_TIP` does above), so this box is the same for every lantern and both views; only `LANTERN_FLOAT`
 * (the pivot) moves it. The vertical crop (`LANTERN_CROP_TOP`) removes the top of the handle loop, so the
 * cropped box is y in [`LANTERN_FLOAT_DROP - LANTERN_BODY_TOP + LANTERN_CROP_TOP`, `LANTERN_FLOAT_DROP -
 * LANTERN_BODY_TOP + 27`] = [42, 93] relative to the pivot.
 */
export function lanternFloatBox(view: FaeryView): Box {
  const at = LANTERN_FLOAT[view];
  return { minX: at.x - 17, maxX: at.x + 18, minY: at.y + 42, maxY: at.y + 93 };
}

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
  /**
   * Extra downward nudge (design px), independent of the scale-about-brim formula below: shrinking `scale`
   * alone keeps the same brow height by design, so a hat that should also sit a little lower needs this
   * explicit addend instead.
   */
  drop?: number;
  /**
   * Forward (+x, since she faces +x at angle 0) nudge applied only in the side view. The fit numbers above are
   * not view-keyed, and reusing them as-is for the profile head sits every hat too far back (toward -x).
   */
  sideX?: number;
  /**
   * Overrides `hairCut` in the side view only. The profile head's hair bulges out toward the back (-x) more
   * than the front head does, so the same crop line that hides the hair in front leaves a sliver of her bun
   * poking out behind the hat in profile; this crops a little more off the top there. Ignored when
   * `sideHairCurve` is set (the curve replaces this single flat line for that hat).
   */
  sideHairCut?: number;
  /**
   * A hat silhouette is not a horizontal line: a bonnet's brim dips at the front and rises toward the back,
   * a pointy hat's crown narrows toward the back. A single `sideHairCut` scalar is only ever correct for one
   * column, so it either leaves a bald gap where the hat's true edge sits higher than the line (leafBonnet)
   * or lets hair poke out above the hat where the edge sits lower than the line (pointyHat). This is a
   * piecewise-linear profile instead: control points in root-local x (same frame as `sideX`/`EXTRA_ART_ANCHOR`,
   * negative = toward her back since she faces +x), each paired with the cut value `sideHairCut` would have
   * held at that x. Values beyond the first/last point extend flat. `composite.ts` samples this per head-image
   * column and bakes a once-per-hat masked head texture (no extra per-frame draw cost).
   */
  sideHairCurve?: readonly { x: number; cut: number }[];
}

export const HAT_DROP = 4;

const pointyHatFit = { scale: 0.75, seatY: -68, hairCut: -73, sideX: 12 };

/** Resize about the brim so the cap still sits at the same height on the brow. */
export const HAT_FIT: Readonly<Record<string, HatFit>> = {
  // The bonnet's profile brim dips low over the forehead (+x) but rises well clear of the head toward the
  // back (-x); a flat cut tuned for the front left a bald gap under the rising back edge (user-reported,
  // 2026-12-17). The curve follows the brim down at the front and eases back to the old flat value further
  // back where the bonnet doesn't reach anyway and full hair should show.
  'head.leafBonnet': {
    scale: 0.75, seatY: -66, hairCut: -91, drop: 5, sideX: 12, sideHairCut: -71,
    // Less negative cut = larger cutY = MORE hair cropped away (composite.ts's `cutY` grows with `cut`). The
    // back (-x) needs LESS cropping than the old flat -71 so hair fills back in under the bonnet's rising
    // back edge instead of leaving bald scalp; the front keeps the old value, which was already correct there.
    sideHairCurve: [{ x: -60, cut: -98 }, { x: -20, cut: -85 }, { x: 10, cut: -71 }, { x: 60, cut: -71 }],
  },
  'head.woolenCap': { scale: 0.78, seatY: -69, hairCut: -90, sideX: 12, sideHairCut: -70 },
  'head.pointyHat': {
    ...pointyHatFit,
    sideHairCurve: [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const [x, y] = pointyHatCrownAt('side', t);
      const { scale, seatY, sideX } = pointyHatFit;
      return {
        x: (x + WORN_HAT_PROFILE_X) * scale + sideX,
        cut: y * scale + seatY * (1 - scale) + POINTY_HAT.hairOverlap,
      };
    }),
  },
  'head.helmet': { scale: 0.75, seatY: -69, hairCut: -89, drop: 5, sideX: 12, sideHairCut: -69 },
};
