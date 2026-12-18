/**
 * THE one owner of "where does an effect come from" on the faery.
 *
 * The geometry has always lived in `fit.ts`, but the *composition* of that geometry into an emission point was
 * duplicated per surface — five independent copies at the last count (the three builder screens, the run rig,
 * and the dev review scenes), each converting composite-local constants to ground-relative units with its own
 * arithmetic. A fix applied to one surface silently left the others wrong, which is why the wand, the lantern
 * and the pixie dust have each been wrong on a different surface at a different time. Everything that emits
 * now asks this module instead.
 *
 * TWO COORDINATE FRAMES, and mixing them is the bug this module exists to prevent. Every raw anchor in
 * `fit.ts` is *composite-local*, where y = 0 sits `FAERY_GROUND` (261) design units ABOVE her feet
 * (`WAND_TIP.front.y` is 48, `OFFHAND.side.y` is 91 — both positive, both above the ground line). Callers
 * place effects relative to her GROUND point. `faeryFxAnchorsLocal` returns ground-relative design units
 * (y negative = above her feet), and `faeryFxAnchors` additionally scales and translates to screen space.
 *
 * Phaser's `startFollow` offset is NOT scaled by the follow target's own transform, so run scenarios that call
 * `car.setScale(...)` must pass that scale in here rather than handing raw design units to the emitter — that
 * was the "really high up and away" bug. `faeryFxAnchors` is the scaled form; use it.
 */
import {
  FAERY_GROUND, FX_ANCHORS, LANTERN_FLOAT, OFFHAND, PROFILE_WAND_GRIP, WAND_TIP, lanternFloatBox, wingTipPoints,
} from './fit';
import type { FaeryView } from './lineupParts';

export interface FxPoint { x: number; y: number }

/**
 * The named emission points. `wingTipL`/`wingTipR` are mirrored in front view; in profile the far wing is not
 * separately modelled (every wings `draw()` emits one combined silhouette), so both resolve to the single near
 * tip behind her back, at negative x — she faces +x.
 */
export type FaeryFxAnchorName = 'wingTipL' | 'wingTipR' | 'wandTip' | 'lanternBottom' | 'pixieHand' | 'mouth';

/** Which aspect of the Model each anchor's geometry varies with (undefined: the same for every build). */
export const FX_ANCHOR_ASPECT: Partial<Record<FaeryFxAnchorName, 'wings'>> = { wingTipL: 'wings', wingTipR: 'wings' };

/** Just the parts of a Model this module reads, so run rigs and dev scenes can pass a partial build. */
export interface FxModel { wings?: string }

const groundRelative = ({ x, y }: FxPoint): FxPoint => ({ x, y: y - FAERY_GROUND });

/**
 * The wand's lit star. Front view draws the tip straight onto the root; profile holds the wand in
 * `PROFILE_WAND_GRIP.leftHand`, drawn at `-drawn + WAND_TIP.side` inside that grip. `runRig` used to spell the
 * profile case as `leftHand + 44` — numerically the same answer today only because `WAND_TIP.side.x` happens to
 * be `drawn.x + 44`, which is exactly the kind of coincidence that breaks the next time the grip moves.
 */
function wandTip(view: FaeryView): FxPoint {
  if (view === 'front') return groundRelative(WAND_TIP.front);
  const { drawn, leftHand } = PROFILE_WAND_GRIP;
  return groundRelative({
    x: leftHand.x - drawn.x + WAND_TIP.side.x,
    y: leftHand.y - drawn.y + WAND_TIP.side.y,
  });
}

/**
 * The LOWEST edge of the drawn, cropped lantern frame, where the bulb sits — not the point it hangs from
 * (playtest: "lantern particle effects should originate from the bottom of the lantern, not the top").
 * `LANTERN_FLOAT_DROP` only drops the pivot a little below `LANTERN_FLOAT`, which lands near the TOP of the
 * cropped frame; `lanternFloatBox().maxY` reaches its bottom. The dev review scenes composed their own
 * `LANTERN_FLOAT + LANTERN_FLOAT_DROP - LANTERN_BODY_TOP` instead and so disagreed with the live screens.
 */
const lanternBottom = (view: FaeryView): FxPoint =>
  ({ x: LANTERN_FLOAT[view].x, y: lanternFloatBox(view).maxY - FAERY_GROUND });

/** Every named emission point, in GROUND-RELATIVE design units (y negative = above her feet). */
export function faeryFxAnchorsLocal(view: FaeryView, model: FxModel = {}): Record<FaeryFxAnchorName, FxPoint> {
  const tips = wingTipPoints(model.wings ?? '', view).map(groundRelative);
  return {
    wingTipL: tips[0],
    // Profile yields exactly one tip, so both sides share it; front mirrors across the spine.
    wingTipR: tips[1] ?? tips[0],
    wandTip: wandTip(view),
    lanternBottom: lanternBottom(view),
    pixieHand: groundRelative(OFFHAND[view]),
    mouth: { ...FX_ANCHORS.mouth[view] },
  };
}

/**
 * Every named emission point in SCREEN space: `anchor` is her ground point on screen and `scaleX`/`scaleY` are
 * the on-screen scale of her art (pass both when a scenario scales the axes differently; `scaleY` defaults to
 * `scaleX`). This is the form every emitter should use — see the module doc on why raw design units handed to
 * `startFollow` overshoot by 1/scale.
 */
export function faeryFxAnchors(
  view: FaeryView, model: FxModel, anchor: FxPoint, scaleX: number, scaleY: number = scaleX,
): Record<FaeryFxAnchorName, FxPoint> {
  const local = faeryFxAnchorsLocal(view, model);
  const out = {} as Record<FaeryFxAnchorName, FxPoint>;
  for (const name of Object.keys(local) as FaeryFxAnchorName[]) {
    out[name] = { x: anchor.x + local[name].x * scaleX, y: anchor.y + local[name].y * scaleY };
  }
  return out;
}
