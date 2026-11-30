/**
 * Camera framing for a pane (pure). Fixed zoom: a pane always shows `STUNT_CAMERA.unitsPerScreen` height units
 * top to bottom (the track reads as one stunt course; heights 0..19 always fit, with room below for the gate
 * controls). The camera pans along the track and only rises when the car flies above the view.
 */
import { STUNT_CAMERA, STUNT_GEOM } from '../config';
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

/** Aim: the exit wall (gate) sits at `gateFrac` of the pane width; high tracks raise the view. */
export function frameAim(geom: PanelGeometry, heights: number[], pane: Pane): ViewFrame {
  const zoom = paneZoom(pane, geom.unitPx);
  const visW = pane.w / zoom;
  return { zoom, centerX: geom.exitWallX - (STUNT_CAMERA.gateFrac - 0.5) * visW, centerY: centerYFor(geom, heights, pane.h / zoom) };
}

/** Run: follow the car (a little ahead of it), rise only when it flies above the view. Exponential smoothing. */
export function frameFollow(sample: PathSample, geom: PanelGeometry, _heights: number[], pane: Pane, prev: ViewFrame, dt: number): ViewFrame {
  const zoom = paneZoom(pane, geom.unitPx);
  const visW = pane.w / zoom, visH = pane.h / zoom;
  const targetX = sample.x + visW * STUNT_GEOM.followLead;
  const base = centerYFor(geom, _heights, visH);
  const topMargin = visH * 0.16;
  // Keep the car at least `topMargin` below the top edge: top = centerY - visH/2 <= sample.y - topMargin.
  const targetY = Math.min(base, sample.y - topMargin + visH / 2);
  const a = 1 - Math.exp(-Math.max(0, dt) / STUNT_CAMERA.followTau);
  return { zoom, centerX: prev.centerX + (targetX - prev.centerX) * a, centerY: prev.centerY + (targetY - prev.centerY) * a };
}
