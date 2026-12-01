/**
 * Camera framing for a pane (pure). Fixed zoom: a pane always shows `STUNT_CAMERA.unitsPerScreen` height units
 * top to bottom (the track reads as one stunt course; heights 0..19 always fit, with room below for the gate
 * controls). The camera pans along the track and only rises when the car flies above the view.
 */
import { STUNT, STUNT_CAMERA } from '../config';
import type { PanelGeometry, PathSample, ViewFrame } from '../core/types';

export interface Pane { w: number; h: number }

/** World width available for the course in a split pane at the minimum aim zoom. */
export function splitAimWidth(): number {
  return STUNT.width / 2 / STUNT_CAMERA.minZoom;
}

export function paneZoom(pane: Pane, unitPx: number): number {
  return pane.h / (STUNT_CAMERA.unitsPerScreen * unitPx);
}

/** World y at the pane's vertical center (height 0 sits `belowUnits` above the bottom edge). */
export function baseCenterY(geom: PanelGeometry): number {
  return geom.groundY - (STUNT_CAMERA.unitsPerScreen / 2 - STUNT_CAMERA.belowUnits) * geom.unitPx;
}

/**
 * Vertical framing. The bottom edge starts `belowStart` units under the panel's start height (little dirt on screen)
 * and only goes lower when needed: the gate opening must sit above the gate-control band, and the lowest track point
 * must show. The top keeps the highest relevant height (and the opening) clear of the equation row; if both cannot
 * fit, the top wins only when the range is taller than the view.
 * `heights` = [start, opening, arrival, ...] (units).
 */
/** Heights to frame: the caller's, else the panel's two baselines (start, result) with the opening at the result. */
function framedHeights(geom: PanelGeometry, heights: number[]): number[] {
  if (heights.length) return heights;
  const m = geom.segments.find((s) => s.kind === 'math');
  const start = geom.segments[0].h0, result = m ? m.h1 : start;
  return [start, result, result];
}

function centerYFor(geom: PanelGeometry, given: number[], visH: number): number {
  const u = geom.unitPx;
  const heights = framedHeights(geom, given);
  const visUnits = visH / u;
  const start = heights[0] ?? 0;
  const lowGround = (geom.groundY - Math.max(...geom.ground.top.map((p) => p.y))) / u; // lowest track point (units)
  const scale = visUnits / STUNT_CAMERA.unitsPerScreen;
  const stripUnits = STUNT_CAMERA.stripUnits * scale;
  // The gate opening keeps the gate controls AND the bottom equation strip under it; the lowest ground only the strip.
  const belowCourse = Math.min(Math.min(...heights.slice(1)) - stripUnits - STUNT_CAMERA.controlBandUnits * scale, lowGround - stripUnits);
  let bottom = Math.min(start - STUNT_CAMERA.belowStart, belowCourse);
  const top = Math.max(...heights) + STUNT_CAMERA.topPadUnits;
  if (bottom + visUnits < top) bottom = top - visUnits;
  bottom = Math.max(bottom, Math.min(-STUNT_CAMERA.belowUnits, belowCourse));
  return geom.groundY - (bottom + visUnits / 2) * u;
}

/**
 * Aim (whole panel): from the entry gate to the exit gate (+ ruler labels), both baselines and the gate control band
 * under the exit gate. Zoom out (never in past `unitsPerScreen`) until the whole panel, car to gate plus the ruler labels, fits the
 * pane. At minimum zoom, use the space reserved for margins and labels to keep both walls in view.
 * Oversized courses use the exit gate as the focal point. High tracks raise the view.
 */
export function frameAim(geom: PanelGeometry, heights: number[], pane: Pane): ViewFrame {
  const pad = STUNT_CAMERA.labelPad;
  const fitW = (pane.w - 2 * STUNT_CAMERA.margin) / (geom.width + 2 * pad);
  let zoom = Math.max(STUNT_CAMERA.minZoom, Math.min(paneZoom(pane, geom.unitPx), fitW));
  // Tall courses: zoom out until the highest point and the opening both fit between the top pad and the strip band.
  const hs = framedHeights(geom, heights);
  const lowGround = (geom.groundY - Math.max(...geom.ground.top.map((p) => p.y))) / geom.unitPx;
  const lowest = Math.min(Math.min(...hs.slice(1)), lowGround + STUNT_CAMERA.controlBandUnits);
  const frac = (STUNT_CAMERA.controlBandUnits + STUNT_CAMERA.stripUnits) / STUNT_CAMERA.unitsPerScreen;
  const needUnits = (Math.max(...hs) + STUNT_CAMERA.topPadUnits - lowest) / (1 - frac);
  if (needUnits > pane.h / zoom / geom.unitPx) zoom = Math.max(STUNT_CAMERA.minZoom, pane.h / (needUnits * geom.unitPx));
  const visW = pane.w / zoom;
  const fits = geom.width <= visW + 1e-6;
  const centerX = fits ? geom.originX + geom.width / 2 : geom.exitWallX - (STUNT_CAMERA.gateFrac - 0.5) * visW;
  return { zoom, centerX, centerY: centerYFor(geom, heights, pane.h / zoom) };
}

/**
 * Run: hold the aim zoom; pan only to keep the car in view (a little ahead), rise for big air. Smoothed.
 * `lead` (Run all / replay): the car is kept left of `followLead` of the view width, so more track ahead shows.
 */
export function frameFollow(sample: PathSample, geom: PanelGeometry, heights: number[], pane: Pane, prev: ViewFrame, dt: number, lead = false): ViewFrame {
  const zoom = prev.zoom;
  const visW = pane.w / zoom, visH = pane.h / zoom;
  const edge = visW * STUNT_CAMERA.followEdge;
  const left = prev.centerX - visW / 2, right = prev.centerX + visW / 2;
  let targetX = prev.centerX;
  const rightEdge = lead ? visW * (1 - STUNT_CAMERA.followLead) : edge;
  if (sample.x > right - rightEdge) targetX = sample.x - visW / 2 + rightEdge;
  else if (sample.x < left + edge) targetX = sample.x + visW / 2 - edge;
  const base = centerYFor(geom, heights, visH);
  const topMargin = visH * 0.16;
  // Keep the car at least `topMargin` below the top edge: top = centerY - visH/2 <= sample.y - topMargin.
  const targetY = Math.min(base, sample.y - topMargin + visH / 2);
  const a = 1 - Math.exp(-Math.max(0, dt) / STUNT_CAMERA.followTau);
  return { zoom, centerX: prev.centerX + (targetX - prev.centerX) * a, centerY: prev.centerY + (targetY - prev.centerY) * a };
}
