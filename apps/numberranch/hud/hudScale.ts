/**
 * The in-game HUD is DOM over the three.js canvas, so its px are physical px, not inside Phaser's
 * scaled camera (docs/NUMBER_RANCH.md, HUD decision 20). `--nr-scale` holds a constant fraction of
 * screen height instead of a constant pixel size: 1080p renders exactly as before, lower
 * resolutions scale down proportionally. Floored so a small desktop window stays readable.
 */
export const HUD_REFERENCE_HEIGHT = 1080;
export const HUD_SCALE_FLOOR = 0.5;

export function computeHudScale(viewportHeight: number): number {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0) return HUD_SCALE_FLOOR;
  return Math.max(HUD_SCALE_FLOOR, viewportHeight / HUD_REFERENCE_HEIGHT);
}
