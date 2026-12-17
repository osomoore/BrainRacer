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
import { WS_ROOM_FX } from '../../config';
import { elementFx } from '../../art/faery/elementArt';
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
