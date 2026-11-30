/**
 * Camera framing for a pane (pure). Fixed zoom: a pane always shows `STUNT_CAMERA.unitsPerScreen` height units
 * top to bottom (the track reads as one stunt course; heights 0..19 always fit, with room below for the gate
 * controls). The camera pans along the track and only rises when the car flies above the view.
 */
import { STUNT_CAMERA } from '../config';
import type { PanelGeometry, PathSample, ViewFrame } from '../core/types';

export interface Pane { w: number; h: number }

export function paneZoom(pane: Pane, unitPx: number): number {
  return pane.h / (STUNT_CAMERA.unitsPerScreen * unitPx);
}

/** World y at the pane's vertical center (height 0 sits `belowUnits` above the bottom edge). */
export function baseCenterY(geom: PanelGeometry): number {
  return geom.groundY - (STUNT_CAMERA.unitsPerScreen / 2 - STUNT_CAMERA.belowUnits) * geom.unitPx;
}

/** Center y that keeps the given heights (and the gate opening) below the top HUD row. */
function centerYFor(geom: PanelGeometry, heights: number[], visH: number): number {
  const hi = Math.max(0, ...heights) + STUNT_CAMERA.topPadUnits;
  return Math.min(baseCenterY(geom), geom.groundY - hi * geom.unitPx + visH / 2);
}

/**
 * Aim: zoom out (never in past `unitsPerScreen`) until the whole panel, car to gate plus the ruler labels, fits the
 * pane; the zoom never drops below `minZoom` (narrow split-screen panes then put the gate at `gateFrac` instead and
 * the intro pan shows the route). High tracks raise the view.
 */
export function frameAim(geom: PanelGeometry, heights: number[], pane: Pane): ViewFrame {
  const pad = STUNT_CAMERA.labelPad;
  const fitW = (pane.w - 2 * STUNT_CAMERA.margin) / (geom.width + 2 * pad);
  const zoom = Math.max(STUNT_CAMERA.minZoom, Math.min(paneZoom(pane, geom.unitPx), fitW));
  const visW = pane.w / zoom;
  const fits = geom.width + 2 * pad <= visW;
  const centerX = fits ? geom.originX + geom.width / 2 : geom.exitWallX - (STUNT_CAMERA.gateFrac - 0.5) * visW;
  return { zoom, centerX, centerY: centerYFor(geom, heights, pane.h / zoom) };
}

/** Run: hold the aim zoom; pan only to keep the car in view (a little ahead), rise for big air. Smoothed. */
export function frameFollow(sample: PathSample, geom: PanelGeometry, heights: number[], pane: Pane, prev: ViewFrame, dt: number): ViewFrame {
  const zoom = prev.zoom;
  const visW = pane.w / zoom, visH = pane.h / zoom;
  const edge = visW * STUNT_CAMERA.followEdge;
  const left = prev.centerX - visW / 2, right = prev.centerX + visW / 2;
  let targetX = prev.centerX;
  if (sample.x > right - edge) targetX = sample.x - visW / 2 + edge;
  else if (sample.x < left + edge) targetX = sample.x + visW / 2 - edge;
  const base = centerYFor(geom, heights, visH);
  const topMargin = visH * 0.16;
  // Keep the car at least `topMargin` below the top edge: top = centerY - visH/2 <= sample.y - topMargin.
  const targetY = Math.min(base, sample.y - topMargin + visH / 2);
  const a = 1 - Math.exp(-Math.max(0, dt) / STUNT_CAMERA.followTau);
  return { zoom, centerX: prev.centerX + (targetX - prev.centerX) * a, centerY: prev.centerY + (targetY - prev.centerY) * a };
}
