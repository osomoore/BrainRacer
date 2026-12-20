import { OrthographicCamera } from 'three';
import { INITIAL_GRAPHICS, NUMBERRANCH, PASTURE_VIEW as VIEW } from '../config';
import type { RiderState } from '../logic/rider';
import type { Viewport } from '../logic/view';
import { HARD_SHARED_ZOOM_MAX, requiredSharedZoom, RIDER_FRAME_RESERVE, USER_ZOOM_MAX } from './framing';

export interface CameraSettings { angle: number; zoom: number }

const ZOOM_TAU = 0.32;

/** North-up shared pasture view. World +x is screen right and world +y is screen down. */
export class PastureCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2 * VIEW.cameraDistance);
  readonly viewport: Viewport = {
    center: { x: 0, y: 0 }, width: 0, height: NUMBERRANCH.height,
    zoom: NUMBERRANCH.height / (INITIAL_GRAPHICS.zoom * VIEW.units), rotation: 0,
  };
  private currentZoom: number = INITIAL_GRAPHICS.zoom;
  /** True when the rider pair is approaching the hard shared-span limit. */
  regroup = false;

  update(riders: readonly RiderState[], aspect: number, dt: number, { angle, zoom }: CameraSettings): void {
    if (riders.length === 0) return;
    const { camera, viewport } = this;
    const bounds = riders.reduce((b, r) => ({
      left: Math.min(b.left, r.x), right: Math.max(b.right, r.x),
      top: Math.min(b.top, r.y), bottom: Math.max(b.bottom, r.y),
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
    viewport.center.x = (bounds.left + bounds.right) / 2;
    viewport.center.y = (bounds.top + bounds.bottom) / 2;
    const userZoom = Math.min(USER_ZOOM_MAX, Math.max(1, zoom));
    const maxZoom = Math.max(HARD_SHARED_ZOOM_MAX, userZoom);
    const xs = riders.map(r => r.x / VIEW.units);
    const ys = riders.map(r => r.y / VIEW.units);
    const spreadZoom = Math.max((Math.max(...xs) - Math.min(...xs) + 2 * RIDER_FRAME_RESERVE) / Math.max(0.2, aspect),
      Math.max(...ys) - Math.min(...ys) + 2 * RIDER_FRAME_RESERVE);
    // Raise the cue near the maximum shared span, not during ordinary camera pullback.
    this.regroup = riders.length > 1 && spreadZoom > maxZoom * 0.9;
    // The movement limit caps normal separation. Fit both riders even if a resize or a
    // settings change puts their current positions outside the new shared span.
    const target = riders.length > 1 ? requiredSharedZoom(riders, aspect, userZoom, Infinity) : userZoom;
    // Pull back immediately when necessary to avoid a clipped rider; ease only zooming in.
    this.currentZoom = target >= this.currentZoom ? target
      : target + (this.currentZoom - target) * Math.exp(-Math.max(0, dt) / ZOOM_TAU);
    viewport.width = viewport.height * aspect;
    viewport.zoom = viewport.height / (this.currentZoom * VIEW.units);
    const x = viewport.center.x / VIEW.units;
    const z = viewport.center.y / VIEW.units;
    const halfSpan = this.currentZoom / 2;
    const tilt = Math.max(12, Math.min(90, angle)) * Math.PI / 180;
    const sinTilt = Math.sin(tilt);
    const cosTilt = Math.cos(tilt);
    camera.left = -halfSpan * aspect;
    camera.right = halfSpan * aspect;
    camera.top = halfSpan * sinTilt;
    camera.bottom = -camera.top;
    camera.position.set(x, sinTilt * VIEW.cameraDistance, z - cosTilt * VIEW.cameraDistance);
    camera.up.set(0, cosTilt, -sinTilt);
    camera.lookAt(x, 0, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
