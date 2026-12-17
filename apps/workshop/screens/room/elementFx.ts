/**
 * Starts the player's equipped Element's particle stream in the workshop room itself (Faery Tale only), anchored
 * above the model the same way stationScreen's playAspectFx does for the station preview. Also carries the pure
 * tunables (clamping + the count->frequency mapping) behind admin-only size/count sliders, documented here.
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
 */
import type Phaser from 'phaser';
import { WS_ELEMENT_FX, WS_ROOM_FX } from '../../config';
import { elementFx } from '../../art/faery/elementArt';
import { PROFILE_WAND_GRIP, WAND_TIP } from '../../art/faery/fit';
import type { FaeryView } from '../../art/faery/lineupParts';
import { Fx } from '../../run/common/fx';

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

/** ms between emissions for a target steady-state particle count (see module doc for the density formula). */
export function elementFxFrequency(count: number): number {
  return Math.max(WS_ROOM_FX.minFrequencyMs, WS_ROOM_FX.lifespanMs / clampElementFxCount(count));
}

export interface ElementFxHandle {
  stop(): void;
  setPos(x: number, y: number): void;
  setTunables(t: ElementFxTunables): void;
}

/**
 * Starts the equipped element's particle stream anchored at `anchor` (room space, matching where rig.root is
 * placed). Returns null when nothing is equipped (elementFx() returns null for an unknown/empty variant id).
 */
export function startElementFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  variantId: string | undefined,
  tunables: ElementFxTunables,
): ElementFxHandle | null {
  const spec = elementFx(variantId ?? '');
  if (!spec) return null;
  const overFor = (t: ElementFxTunables): Record<string, unknown> => ({
    ...(spec.over ?? {}),
    lifespan: WS_ROOM_FX.lifespanMs,
    scale: clampElementFxSize(t.size),
    frequency: elementFxFrequency(t.count),
  });
  let stream = fx.stream(parent, spec.kind, null, anchor.x, anchor.y, elementFxFrequency(tunables.count), overFor(tunables));
  return {
    stop: () => stream.stop(),
    setPos: (x, y) => stream.setPos(x, y),
    setTunables: (t) => {
      // Fx.stream has no live config updater, so re-tuning tears down and restarts the emitter at the same anchor.
      stream.stop();
      stream = fx.stream(parent, spec.kind, null, anchor.x, anchor.y, elementFxFrequency(t.count), overFor(t));
    },
  };
}

/**
 * Ambient (stations/board) element fx: a quieter version of the room stream follows her onto the other faery
 * surfaces (see WS_ELEMENT_FX's module doc in config.ts). She has two emission sites, different in character:
 *
 *   - wing motes: two mirrored streams level with her wings, arcing UP and AWAY from her body so neither crosses
 *     her torso (a single centred emitter reads as something shooting out of her chest). These sit BEHIND her.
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
  return Math.max(WS_ROOM_FX.minFrequencyMs, WS_ELEMENT_FX.trailLifespanMs / Math.max(1, Math.round(count)));
}

/**
 * The wand's lit tip, as an offset from the model rig's own local origin (its ground anchor), for the faery
 * `view` in force. Front view draws the tip straight onto the root (see composite.ts's `WAND_TIP.front` use);
 * side view holds the wand in the hand grip at `PROFILE_WAND_GRIP.leftHand`, drawn at `-drawn + WAND_TIP.side`
 * inside that grip, so the root-local point is the grip's anchor plus that same offset.
 */
export function wandTipLocal(view: FaeryView): { x: number; y: number } {
  if (view === 'front') return { ...WAND_TIP.front };
  const { drawn, leftHand } = PROFILE_WAND_GRIP;
  return { x: leftHand.x - drawn.x + WAND_TIP.side.x, y: leftHand.y - drawn.y + WAND_TIP.side.y };
}

export interface RigSize { width: number; height: number }

/**
 * Starts the two mirrored wing-mote streams for the equipped element, anchored level with her wings (see the
 * module doc above). `anchor` is her ground point and `rig` is her measured on-screen width/height (already
 * multiplied by whatever scale the screen fit her to), so the wing offsets scale with her. Returns null when
 * nothing is equipped, same as `startElementFx`.
 */
export function startWingArcFx(
  fx: Fx,
  parent: Phaser.GameObjects.Container,
  anchor: { x: number; y: number },
  rig: RigSize,
  variantId: string | undefined,
  count: number,
  size: number = WS_ELEMENT_FX.ambientSize,
): { stop(): void } | null {
  const spec = elementFx(variantId ?? '');
  if (!spec) return null;
  const [leftCount, rightCount] = splitAmbientCount(count);
  const dx = rig.width * WS_ELEMENT_FX.wingOffsetX;
  const dy = rig.height * WS_ELEMENT_FX.wingOffsetY;
  const y = anchor.y - dy;
  const over = (angle: { min: number; max: number }): Record<string, unknown> => ({
    ...(spec.over ?? {}),
    lifespan: WS_ELEMENT_FX.trailLifespanMs,
    scale: clampElementFxSize(size),
    angle,
    speed: WS_ELEMENT_FX.arcSpeed,
    gravityY: WS_ELEMENT_FX.arcGravityY,
  });
  const left = fx.stream(parent, spec.kind, null, anchor.x - dx, y, wingArcFrequency(leftCount), over(WS_ELEMENT_FX.arcLeft));
  const right = fx.stream(parent, spec.kind, null, anchor.x + dx, y, wingArcFrequency(rightCount), over(WS_ELEMENT_FX.arcRight));
  return { stop: () => { left.stop(); right.stop(); } };
}
