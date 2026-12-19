/**
 * Pure math behind the Element's presence during a faery run: the wing trail and wand-tip sparkle wired up in
 * `run/common/side.ts` (SideStage.place), and the win burst wired up in `art/faery/runRig.ts`
 * (FaeryRunRig.play('celebrate')). Phaser-free so it is unit tested directly; see WS_ELEMENT_FX in config.ts
 * for what each tunable means and why these shapes were chosen (a wake off the wings, never a jet out of her
 * chest; a quieter accent at the active wand tip).
 */

export interface TrailAnchor { x: number; y: number }
export interface WingAnchors { left: TrailAnchor; right: TrailAnchor }

/**
 * Two mirrored anchors level with her wings, as fractions of the rig's measured width/height from the ground
 * anchor (so they scale with however the run has fitted her, per WS_ELEMENT_FX.wingOffsetX/Y).
 */
export function wingAnchors(width: number, height: number, offsetX: number, offsetY: number): WingAnchors {
  const dx = width * offsetX;
  const dy = -height * offsetY;
  return { left: { x: -dx, y: dy }, right: { x: dx, y: dy } };
}

/** ms between emissions for one Fx.stream so it averages `count` particles alive at once (fx.ts's density doc). */
export function streamFrequency(count: number, lifespanMs: number): number {
  return lifespanMs / Math.max(1, count);
}

/** Per-side frequency so the two mirrored wing emitters together average `totalCount` particles, not double it. */
export function wingTrailFrequency(totalCount: number, lifespanMs: number): number {
  return streamFrequency(totalCount / 2, lifespanMs);
}

/** The wand-tip accent is quieter than the wing trail: about a third of its count, never zero when equipped. */
export function wandSparkleCount(totalCount: number): number {
  return Math.max(1, Math.round(totalCount / 3));
}

/**
 * Scales a rig-local anchor point (unscaled design units, from `runRig.ts`'s `anchor()`) by the rig's own
 * actual on-screen scale. `Fx.stream`'s `startFollow(target, offsetX, offsetY)` (Phaser's particle emitter)
 * positions the emitter at `target.{x,y} + offset`, WITHOUT scaling that offset by the target's own
 * `scaleX`/`scaleY` — so an anchor used raw overshoots by `1 / scale` once the run has fitted the faery to the
 * stage at anything other than 1:1 (every faery run scenario calls `car.setScale(...)` before `place()`).
 * `scaleX`/`scaleY` separately, not one `scale`, because a couple of scenarios scale non-uniformly
 * (thornHedge's airborne squash).
 */
export function scaledAnchor(anchor: TrailAnchor, scaleX: number, scaleY: number): TrailAnchor {
  return { x: anchor.x * scaleX, y: anchor.y * scaleY };
}

/** Transform a ground-relative rig anchor into its parent layer. */
export function positionedAnchor(anchor: TrailAnchor, target: TrailAnchor & { scaleX: number; scaleY: number; rotation: number }): TrailAnchor {
  const p = scaledAnchor(anchor, target.scaleX, target.scaleY);
  const c = Math.cos(target.rotation), s = Math.sin(target.rotation);
  return { x: target.x + p.x * c - p.y * s, y: target.y + p.x * s + p.y * c };
}
