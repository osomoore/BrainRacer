/** Camera framing for a pane (pure). World px, y down; heights in units. */
import { STUNT, STUNT_CAMERA, STUNT_GEOM } from '../config';
import type { PanelGeometry, PathSample, ViewFrame } from '../core/types';

export interface Pane { w: number; h: number }

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** World y range (top, bottom) covering the given heights plus the opening above the tallest. */
function verticalRange(geom: PanelGeometry, heights: number[]): { top: number; bottom: number } {
  const hs = heights.length > 0 ? heights : [0, geom.maxHeight];
  const hi = Math.max(...hs);
  const lo = Math.min(...hs);
  return { top: geom.groundY - (hi + STUNT.openingUnits) * geom.unitPx, bottom: geom.groundY - lo * geom.unitPx };
}

/** Zoom that fits `w` x `h` world px in the pane (minus margins), clamped. */
function fitZoom(pane: Pane, w: number, h: number): number {
  const zx = w > 0 ? (pane.w - 2 * STUNT_CAMERA.margin) / w : Infinity;
  const zy = h > 0 ? (pane.h - 2 * STUNT_CAMERA.margin) / h : Infinity;
  return clamp(Math.min(zx, zy), STUNT_CAMERA.minZoom, STUNT_CAMERA.maxZoom);
}

/** Whole panel width and the given heights fit the pane. When the width cannot fit at min zoom, the view shows the exit end. */
export function frameAim(geom: PanelGeometry, heights: number[], pane: Pane): ViewFrame {
  const { top, bottom } = verticalRange(geom, heights);
  // Ruler numbers sit outside both walls: frame them too.
  const pad = STUNT_CAMERA.labelPad;
  const x0 = geom.originX - pad, width = geom.width + 2 * pad;
  const zoom = fitZoom(pane, width, bottom - top);
  const visW = (pane.w - 2 * STUNT_CAMERA.margin) / zoom;
  const centerX = width <= visW
    ? x0 + width / 2
    : x0 + width - visW / 2 + STUNT_CAMERA.margin / zoom;
  return { zoom, centerX, centerY: (top + bottom) / 2 };
}

/** Smoothly follow the car; the zoom always fits the relevant heights (when the clamp allows). */
export function frameFollow(sample: PathSample, geom: PanelGeometry, heights: number[], pane: Pane, prev: ViewFrame, dt: number): ViewFrame {
  const { top, bottom } = verticalRange(geom, heights);
  const zoom = fitZoom(pane, 0, bottom - top);
  const visW = pane.w / zoom;
  const visH = pane.h / zoom;
  const minX = geom.originX;
  const maxX = geom.originX + geom.width;
  const targetX = geom.width <= visW ? geom.originX + geom.width / 2
    : clamp(sample.x + visW * STUNT_GEOM.followLead, minX + visW / 2, maxX - visW / 2);
  const cTop = top - STUNT_CAMERA.margin / zoom;
  const cBottom = bottom + STUNT_CAMERA.margin / zoom;
  const targetY = cBottom - cTop <= visH ? (cTop + cBottom) / 2 : clamp(sample.y, cTop + visH / 2, cBottom - visH / 2);
  const a = 1 - Math.exp(-Math.max(0, dt) / STUNT_CAMERA.followTau);
  return {
    zoom: prev.zoom + (zoom - prev.zoom) * a,
    centerX: prev.centerX + (targetX - prev.centerX) * a,
    centerY: prev.centerY + (targetY - prev.centerY) * a,
  };
}
