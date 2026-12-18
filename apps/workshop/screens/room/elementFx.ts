/**
 * Faery Tale's particle FX: her equipped Element throws a wing-arc stream everywhere she's shown live (the
 * workshop room, stations, the challenge board), plus two narrower effects — the Extra's Pixie Dust falling
 * from her hand, and station-only light particles coloured to the equipped Lantern. Also carries the pure
 * tunables (clamping + the count->frequency mapping) behind admin-only size/count sliders, documented here.
 *
 * Every stream in this file is gated by the admin particle-quality setting (`shell/particleQuality.ts`):
 * 'off' makes the start function return null (no emitter created at all), 'light' thins the requested count by
 * `WS_PARTICLE_QUALITY.lightScale` before it reaches the count->frequency math, and 'normal' passes counts
 * through unchanged. Every `start*Fx` function below funnels its count through `qualityScaledCount` so no call
 * site has to remember to check the setting itself.
 *
 * Density mapping: Fx.stream (run/common/fx.ts) emits `quantity` particles every `frequency` ms, each living
 * `over.lifespan` ms; steady-state particles alive on screen is approximately `quantity * lifespan / frequency`.
 * We leave quantity at Fx.stream's default of 1 per tick and fix lifespan to WS_ROOM_FX.lifespanMs (overriding
 * each element's own preset lifespan, so the same "count" means the same density for every element), which
 * reduces the count slider to solving for frequency: `frequency = lifespan / count`, floored at
 * WS_ROOM_FX.minFrequencyMs so a huge count can't flood the emitter every frame.
 *
 * Size mapping: `over.scale` is set to a flat number (the slider's size value) rather than the preset's own
 * {start, end} shrink/grow curve, because elementFx() only hands us a kind + tint-ish overrides, not the
 * preset's internal scale animation (that lives in fx.ts's private preset table, which we must not reach into
 * or duplicate). A flat scale still reads as "bigger/smaller particles" when dragged, which is the point of the
 * slider.
 *
 * All three surfaces (room, stations, board) now source her element's particles from her WINGTIPS and arc them
 * (see `startWingArcFx` / `startRoomElementFx`) — the room used to anchor a single centred stream at a flat
 * fraction of her height (roughly her neck), which read as something shooting out of her throat. The wing-arc
 * anchors are fractions of the rig's own box (`FX_ANCHORS.wingTip` in `art/faery/fit.ts` exposes the same
 * fractions as `wingOffsetX`/`wingOffsetY` below, for anything that wants the point without the stream).
 */
import type Phaser from 'phaser';
import { WS_ELEMENT_FX, WS_ROOM_FX } from '../../config';
import { elementFx } from '../../art/faery/elementArt';
import { FAERY_GROUND, LANTERN_FLOAT, OFFHAND, PROFILE_WAND_GRIP, WAND_TIP, lanternFloatBox, wingTipPoints } from '../../art/faery/fit';
import type { FaeryView } from '../../art/faery/lineupParts';
import { Fx, type FxKind } from '../../run/common/fx';
import { getParticleQuality, qualityScaledCount, qualityScaledLifespan } from '../../shell/particleQuality';

// Re-exported so existing imports from this module (boardScreen.ts, stationScreen.ts, the test file) keep
// working — the scaling itself now lives in shell/particleQuality.ts, where songArt.ts can reach it too
// without this screens-layer file importing it the other way around.
export { qualityScaledCount, qualityScaledLifespan };

export interface ElementFxTunables {
  count: number;
  size: number;
}

export const ELEMENT_FX_DEFAULTS: ElementFxTunables = { count: WS_ROOM_FX.countDefault, size: WS_ROOM_FX.sizeDefault };

export function clampElementFxCount(count: number): number {
  return Math.min(WS_ROOM_FX.countMax, Math.max(WS_ROOM_FX.countMin, count));
}

export function clampElementFxSize(size: number): number {
  return Math.min(WS_ROOM_FX.sizeMax, Math.max(WS_ROOM_FX.sizeMin, size));
}

/** ms between emissions for a target steady-state particle count (see module doc for the density formula).
 * Uses the quality-scaled lifespan (see WS_PARTICLE_QUALITY.lifespanScale's doc) as its own basis, so a
 * longer-lived particle at 'normal' quality is paired with a proportionally longer gap between emissions —
 * the steady-state count this function is named for stays put; only how long each particle lingers changes. */
export function elementFxFrequency(count: number): number {
  return Math.max(WS_ROOM_FX.minFrequencyMs, qualityScaledLifespan(WS_ROOM_FX.lifespanMs) / clampElementFxCount(count));
}

export interface ElementFxHandle {
  stop(): void;
  setPos(x: number, y: number): void;
  setTunables(t: ElementFxTunables): void;
}

/**
 * Starts the equipped element's particle stream anchored at `anchor` (room space, matching where rig.root is
 * placed). Returns null when nothing is equipped (elementFx() returns null for an unknown/empty variant id,
 * and `opts.fallback` is not given) or when the particle-quality setting is 'off'. Used today for the wand-tip
 * sparkle (station/board/room); the room's own body glow now goes through `startRoomElementFx` instead (see
 * that function's doc).
 *
 * `opts.fallback` is how the wand-tip callers show a neutral sparkle (`WAND_NEUTRAL_FX`, art/faery/elementArt.ts)
 * before any Element is owned — the Wand station is reachable from the very first starter build, so "nothing
 * equipped" cannot mean "show nothing" there the way it correctly does for the wing-arc body aura.
 */
export function startElementFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  variantId: string | undefined,
  tunables: ElementFxTunables,
  opts?: { fallback?: { kind: FxKind; over?: Record<string, unknown> } },
): ElementFxHandle | null {
  const spec = elementFx(variantId ?? '') ?? opts?.fallback ?? null;
  if (!spec) return null;
  if (getParticleQuality() === 'off') return null;
  const overFor = (t: ElementFxTunables): Record<string, unknown> => ({
    ...(spec.over ?? {}),
    lifespan: qualityScaledLifespan(WS_ROOM_FX.lifespanMs),
    scale: clampElementFxSize(t.size),
    frequency: elementFxFrequency(qualityScaledCount(t.count)),
    // Launch + gravity (WS_ELEMENT_FX's "MOTION PROFILE 1"): the wand-tip sparkle gets a little toss upward
    // and arcs back down, same shape as the wing motes, instead of whichever raw angle/gravity the element's
    // own preset happened to carry (some of those billow outward, which read oddly for a tight tip accent).
    angle: WS_ELEMENT_FX.launchAngle,
    speed: WS_ELEMENT_FX.arcSpeed,
    gravityY: WS_ELEMENT_FX.arcGravityY,
  });
  let stream = fx.stream(parent, spec.kind, null, anchor.x, anchor.y, elementFxFrequency(qualityScaledCount(tunables.count)), overFor(tunables));
  return {
    stop: () => stream.stop(),
    setPos: (x, y) => stream.setPos(x, y),
    setTunables: (t) => {
      // Fx.stream has no live config updater, so re-tuning tears down and restarts the emitter at the same anchor.
      stream.stop();
      stream = fx.stream(parent, spec.kind, null, anchor.x, anchor.y, elementFxFrequency(qualityScaledCount(t.count)), overFor(t));
    },
  };
}

/**
 * Ambient (stations/board) element fx: a quieter version of the room stream follows her onto the other faery
 * surfaces (see WS_ELEMENT_FX's module doc in config.ts). She has two emission sites, different in character:
 *
 *   - wing motes: two mirrored streams level with her wings, launched UP and AWAY from her body so neither
 *     crosses her torso (a single centred emitter reads as something shooting out of her chest). These sit
 *     BEHIND her, and now genuinely arc down again before they die — WS_ELEMENT_FX's "launch + gravity"
 *     motion profile (`arcSpeed`/`arcGravityY`), the fix for a mote that used to drift up forever.
 *   - wand sparkle: a small, tighter twinkle at the wand's lit tip, reusing the room's own `startElementFx` with
 *     a lower count. Unlike the wing motes this is the active/magic end and may sit IN FRONT of her.
 *
 * Phaser Containers paint children in list order, not by `.depth` (depth only sorts top-level scene children),
 * so z-order is the caller's job: pass a `parent` already positioned/ordered to paint behind (or in front of)
 * whatever model she's drawn on. See stationScreen.ts / boardScreen.ts for how each surface arranges that.
 */

/** Splits an ambient `count` across the two mirrored wing emitters so their combined steady-state density
 * matches a single stream at that count (see elementFxFrequency's doc for the density formula). */
export function splitAmbientCount(count: number): [left: number, right: number] {
  const total = Math.max(0, Math.round(count));
  const left = Math.floor(total / 2);
  return [left, total - left];
}

/** The wand sparkle is deliberately quieter than the wing motes: roughly a third of the ambient count. */
export function wandSparkleCount(ambientCount: number): number {
  return Math.max(1, Math.round(ambientCount / 3));
}

/** ms between emissions for a target steady-state count on a wing emitter (longer-lived than the room's motes
 * so the arc reads as a trail, not a twinkle; see WS_ELEMENT_FX.trailLifespanMs). */
export function wingArcFrequency(count: number): number {
  return Math.max(WS_ROOM_FX.minFrequencyMs, qualityScaledLifespan(WS_ELEMENT_FX.trailLifespanMs) / Math.max(1, Math.round(count)));
}

/**
 * The wand's lit tip, relative to her GROUND LINE (feet), for the faery `view` in force. The raw WAND_TIP
 * constant is composite-local, 261 design-units UP from the ground, so we subtract FAERY_GROUND to get a
 * point that callers can add directly to their ground anchor without further arithmetic.
 *
 * Front view draws the tip straight onto the root (see composite.ts's `WAND_TIP.front` use); side view holds
 * the wand in the hand grip at `PROFILE_WAND_GRIP.leftHand`, drawn at `-drawn + WAND_TIP.side` inside that grip.
 */
export function wandTipLocal(view: FaeryView): { x: number; y: number } {
  if (view === 'front') {
    return { x: WAND_TIP.front.x, y: WAND_TIP.front.y - FAERY_GROUND };
  }
  const { drawn, leftHand } = PROFILE_WAND_GRIP;
  return {
    x: leftHand.x - drawn.x + WAND_TIP.side.x,
    y: leftHand.y - drawn.y + WAND_TIP.side.y - FAERY_GROUND,
  };
}

/**
 * The real per-variant, per-view wingtip point(s), relative to her GROUND LINE (feet), for the faery in
 * `view` in force. The raw wingTipPoints (from fit.ts) are composite-local, 261 design-units UP from the
 * ground, so we subtract FAERY_GROUND from each y to get points that callers can add directly to their ground
 * anchor without further arithmetic.
 *
 * Front returns both tips (mirrored across x = 0, since both wings are visible face-on). Side returns exactly
 * ONE point — the near tip behind her back (negative x, NOT centred on her spine). Unlike the old
 * measuredWingBox fallback, this reads the actual drawn geometry per wings id, so a small pair of wings gets a
 * tip closer to her back and a large pair gets one further out.
 */
export function wingTipLocal(wingsVariantId: string, view: FaeryView): readonly { x: number; y: number }[] {
  const points = wingTipPoints(wingsVariantId, view);
  return points.map((p) => ({ x: p.x, y: p.y - FAERY_GROUND }));
}

/**
 * Starts the wing-mote stream(s) for the equipped element, anchored at the real per-variant wingtip(s)
 * (see the module doc above). `anchor` is her ground point, `elementVariantId` is the equipped element
 * variant id (for the fx spec), `wingsVariantId` is the equipped wings variant id (for the tip points),
 * and `scale` is the on-screen scale multiplier. Returns null when nothing is equipped or particle quality is
 * 'off', same as `startElementFx`.
 *
 * `view` matters: in front view her wings art is one bilaterally-symmetric sprite spanning both sides of her
 * spine, so two mirrored streams (fanning up-left and up-right) is right, anchored at the two wingtips.
 * In side view (composite.ts's `createFaeryComposite`) there is only ONE wing sprite — the side silhouette of
 * both wings together, drawn centred behind her back — so a single stream at the near wingtip (negative x,
 * behind her back, NOT on her spine). The old centred stream that read as "emits from both sides" has been
 * replaced with the real wingtip location.
 */
export function startWingArcFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  elementVariantId: string | undefined,
  wingsVariantId: string | undefined,
  count: number,
  scale: number,
  size: number = WS_ELEMENT_FX.ambientSize,
  view: FaeryView = 'front',
): { stop(): void } | null {
  const spec = elementFx(elementVariantId ?? '');
  if (!spec) return null;
  if (getParticleQuality() === 'off') return null;
  const tips = wingTipLocal(wingsVariantId ?? '', view);
  const over = (angle: { min: number; max: number }): Record<string, unknown> => ({
    ...(spec.over ?? {}),
    lifespan: qualityScaledLifespan(WS_ELEMENT_FX.trailLifespanMs),
    scale: clampElementFxSize(size),
    angle,
    speed: WS_ELEMENT_FX.arcSpeed,
    gravityY: WS_ELEMENT_FX.arcGravityY,
  });
  if (view === 'side') {
    // Side view: exactly one tip, at the near wingtip (negative x, behind her back, not at her spine).
    // wingTipLocal returns exactly one point in side view.
    const total = qualityScaledCount(count) || 1;
    const tip = tips[0];
    const single = fx.stream(
      parent,
      spec.kind,
      null,
      anchor.x + tip.x * scale,
      anchor.y + tip.y * scale,
      wingArcFrequency(total),
      over({ min: WS_ELEMENT_FX.arcLeft.min, max: WS_ELEMENT_FX.arcRight.max }),
    );
    return { stop: () => single.stop() };
  }
  // Front view: two mirrored tips, one stream per side, split the count between them.
  const [leftCount, rightCount] = splitAmbientCount(qualityScaledCount(count));
  const leftTip = tips[0];
  const rightTip = tips[1];
  const left = fx.stream(
    parent,
    spec.kind,
    null,
    anchor.x + leftTip.x * scale,
    anchor.y + leftTip.y * scale,
    wingArcFrequency(leftCount || 1),
    over(WS_ELEMENT_FX.arcLeft),
  );
  const right = fx.stream(
    parent,
    spec.kind,
    null,
    anchor.x + rightTip.x * scale,
    anchor.y + rightTip.y * scale,
    wingArcFrequency(rightCount || 1),
    over(WS_ELEMENT_FX.arcRight),
  );
  return { stop: () => { left.stop(); right.stop(); } };
}

export interface RoomElementFxHandle {
  stop(): void;
  setTunables(t: ElementFxTunables): void;
}

/**
 * The room's equivalent of `startWingArcFx`, but retunable like `startElementFx` used to be (the admin-only
 * size/count sliders in roomScreen.ts need to re-tune a live stream in place). This replaces the room's old
 * single centred stream at a flat fraction of her height — that anchor sat roughly at her neck, so the element
 * visibly shot out of her throat instead of coming from her wings like every other surface. Routing the room
 * through the same wing-arc shape as stations/board fixes both the anchor and the "never comes down" arc in
 * one move (the arc fix itself is WS_ELEMENT_FX's "launch + gravity" motion profile, shared by every caller).
 */
export function startRoomElementFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  elementVariantId: string | undefined,
  wingsVariantId: string | undefined,
  scale: number,
  tunables: ElementFxTunables,
  view: FaeryView = 'front',
): RoomElementFxHandle | null {
  if (!elementFx(elementVariantId ?? '')) return null;
  let handle = startWingArcFx(fx, parent, anchor, elementVariantId, wingsVariantId, tunables.count, scale, tunables.size, view);
  return {
    stop: () => handle?.stop(),
    setTunables: (t) => {
      handle?.stop();
      handle = startWingArcFx(fx, parent, anchor, elementVariantId, wingsVariantId, t.count, scale, t.size, view);
    },
  };
}

// --- "fall": no upward launch at all — Pixie Dust and the lantern's light (WS_ELEMENT_FX's MOTION PROFILE 2) --

/** The `over` shared by both fall effects: straight down, no launch, gentle accelerating gravity. Lifespan is
 * quality-scaled (see WS_PARTICLE_QUALITY.lifespanScale's doc) same as every other stream in this file. */
function fallOver(scale: unknown): Record<string, unknown> {
  return {
    lifespan: qualityScaledLifespan(WS_ELEMENT_FX.fallLifespanMs),
    angle: WS_ELEMENT_FX.fallAngle,
    speed: WS_ELEMENT_FX.fallSpeed,
    gravityY: WS_ELEMENT_FX.fallGravityY,
    scale,
  };
}

// --- extra.pixieDust: gentle sand-like fall from wherever the equipped Extra is shown ----------------------

/**
 * The equipped Extra's location, relative to her GROUND LINE (feet), for the faery `view` in force. The raw
 * OFFHAND constant is composite-local, 261 design-units UP from the ground, so we subtract FAERY_GROUND to get
 * a point that callers can add directly to their ground anchor without further arithmetic. `OFFHAND` (fit.ts)
 * already resolves to this point for both views — see that constant's doc and `composite.ts`'s use of it.
 */
export function pixieDustLocal(view: FaeryView): { x: number; y: number } {
  const hand = OFFHAND[view];
  return { x: hand.x, y: hand.y - FAERY_GROUND };
}

/**
 * Starts the Pixie Dust fall at `anchor` (root-space point, in `pixieDustLocal` units) scaled and translated
 * by the caller to screen space, same convention as `wandTipLocal`'s callers. Returns null unless
 * `extra.pixieDust` is the equipped Extra, or when particle quality is 'off'.
 */
export function startPixieDustFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  extraVariantId: string | undefined,
): { stop(): void } | null {
  if (extraVariantId !== 'extra.pixieDust') return null;
  if (getParticleQuality() === 'off') return null;
  const count = qualityScaledCount(WS_ELEMENT_FX.pixieDustCount);
  const frequency = Math.max(WS_ROOM_FX.minFrequencyMs, qualityScaledLifespan(WS_ELEMENT_FX.fallLifespanMs) / Math.max(1, count));
  const stream = fx.stream(parent, 'pixieDust', null, anchor.x, anchor.y, frequency, fallOver(WS_ELEMENT_FX.pixieDustSize));
  return { stop: () => stream.stop() };
}

// --- lantern: light particles coloured to the equipped lantern -----------------------------------------------

/** The tint for the equipped lantern's light particles, or undefined for `lantern.none`/unknown ids. */
export function lanternGlowTint(lanternVariantId: string | undefined): number | undefined {
  return lanternVariantId ? WS_ELEMENT_FX.lanternGlowTint[lanternVariantId] : undefined;
}

/**
 * The lantern's light-drop point, relative to her GROUND LINE (feet), for the faery `view` in force: the
 * LOWEST edge of the drawn, cropped lantern frame (`lanternFloatBox`'s `maxY`), not the hang point it swings
 * from. Playtest: "lantern particle effects should originate from the bottom of the lantern, not the top" —
 * `LANTERN_FLOAT_DROP` (44) only hangs the lantern's pivot container a little below `LANTERN_FLOAT`, which is
 * close to the TOP of the frame once the handle loop is cropped off (`lanternFloatBox`'s own doc: cropped box
 * is y in [42, 93] relative to this same pivot, i.e. `LANTERN_FLOAT_DROP` of 44 sits just past the top of that
 * range). Using the box's `maxY` (93) instead reaches the bottom of the frame where the light bulb sits.
 */
export function lanternFloatLocal(view: FaeryView): { x: number; y: number } {
  const at = LANTERN_FLOAT[view];
  return { x: at.x, y: lanternFloatBox(view).maxY - FAERY_GROUND };
}

/**
 * Starts a small coloured light falling from the lantern's float point, live wherever she's shown with a
 * lantern equipped (not just its own station preview — playtest: "not visible at all", because this used to
 * only run on the Lantern station itself; the room now starts it too, alongside Pixie Dust). Draws the 'glow'
 * kind (run/common/fx.ts) — a small, solid, fully-opaque dot — rather than 'sparkle's hollow spinning star,
 * which read as too faint at a size big enough to notice. Fully overrides its motion with the shared "fall"
 * profile (MOTION PROFILE 2): light drifts straight down, it doesn't launch. Returns null for
 * `lantern.none`/unknown ids or when particle quality is 'off'.
 */
export function startLanternLightFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  lanternVariantId: string | undefined,
): { stop(): void } | null {
  const tint = lanternGlowTint(lanternVariantId);
  if (tint === undefined) return null;
  if (getParticleQuality() === 'off') return null;
  const count = qualityScaledCount(WS_ELEMENT_FX.lanternLightCount);
  const frequency = Math.max(WS_ROOM_FX.minFrequencyMs, qualityScaledLifespan(WS_ELEMENT_FX.fallLifespanMs) / Math.max(1, count));
  const stream = fx.stream(parent, 'glow', null, anchor.x, anchor.y, frequency, { ...fallOver({ start: WS_ELEMENT_FX.lanternLightSize, end: 0 }), tint });
  return { stop: () => stream.stop() };
}
