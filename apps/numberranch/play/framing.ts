import { PASTURE_VIEW } from '../config';
import type { RiderState } from '../logic/rider';

/** World-unit reserve around each horse for its body, collision displacement and edge HUD inset. */
export const RIDER_FRAME_RESERVE = 2.4;
export const HARD_SHARED_ZOOM_MAX = 26;
export const USER_ZOOM_MAX = 50;

/** Smallest zoom that contains all riders, with reserve, at this viewport aspect. */
export function requiredSharedZoom(riders: readonly RiderState[], aspect: number, baseZoom: number,
  maxZoom = Math.max(HARD_SHARED_ZOOM_MAX, Math.min(USER_ZOOM_MAX, baseZoom))): number {
  if (!riders.length) return baseZoom;
  const xs = riders.map(r => r.x / PASTURE_VIEW.units);
  const ys = riders.map(r => r.y / PASTURE_VIEW.units);
  const width = Math.max(...xs) - Math.min(...xs) + 2 * RIDER_FRAME_RESERVE;
  const height = Math.max(...ys) - Math.min(...ys) + 2 * RIDER_FRAME_RESERVE;
  const safeBase = Math.min(USER_ZOOM_MAX, Math.max(0, baseZoom));
  return Math.min(Math.max(maxZoom, safeBase), Math.max(safeBase, height, width / Math.max(0.2, aspect)));
}

/**
 * Scales only an outward component of a proposed world-space displacement near the shared
 * maximum-span boundary. `move` is in rider position units (px), before collision resolution.
 * Tangential/inward motion is preserved; x/y are checked independently for diagonal safety.
 */
export function limitSharedMove(riders: readonly RiderState[], index: number,
  move: { x: number; y: number }, aspect: number, settings: { angle: number; zoom: number }): { x: number; y: number } {
  if (riders.length < 2 || index < 0 || index >= riders.length) return { ...move };
  const zoom = Math.max(HARD_SHARED_ZOOM_MAX, Math.min(USER_ZOOM_MAX, settings.zoom));
  const radiusX = Math.max(0, zoom * Math.max(0.2, aspect) - 2 * RIDER_FRAME_RESERVE) * PASTURE_VIEW.units;
  const radiusY = Math.max(0, zoom - 2 * RIDER_FRAME_RESERVE) * PASTURE_VIEW.units;
  const rider = riders[index];
  const partner = riders[index === 0 ? 1 : 0];
  const slowDistance = RIDER_FRAME_RESERVE * PASTURE_VIEW.units;
  const limit = (delta: number, separation: number, span: number) => {
    const room = Math.max(0, span - Math.sign(delta) * separation);
    return room > 0 ? Math.sign(delta) * Math.min(Math.abs(delta) * Math.min(1, room / slowDistance), room) : 0;
  };
  return {
    x: limit(move.x, rider.x - partner.x, radiusX),
    y: limit(move.y, rider.y - partner.y, radiusY),
  };
}
