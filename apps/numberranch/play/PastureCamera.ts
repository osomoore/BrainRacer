import { OrthographicCamera } from 'three';
import { INITIAL_GRAPHICS, NUMBERRANCH, PASTURE_VIEW as VIEW } from '../config';
import type { RiderState } from '../logic/rider';
import type { Viewport } from '../logic/view';
import { HARD_SHARED_ZOOM_MAX, requiredSharedZoom, USER_ZOOM_MAX } from './framing';

export interface CameraSettings { angle: number; zoomAtRest: number; zoomAtSpeed: number; riderMaxSpeed: number; mountGallopSpeeds?: readonly number[]; regionalWeight?: number; regionalLiftPercent?: number }

/** North-up shared pasture view. World +x is screen right and world +y is screen down. */
export class PastureCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2 * VIEW.cameraDistance);
  readonly viewport: Viewport = {
    center: { x: 0, y: 0 }, width: 0, height: NUMBERRANCH.height,
    zoom: NUMBERRANCH.height / (VIEW.zoomAtRest * VIEW.units), rotation: 0,
  };
  private currentZoom?: number;
  /** True when the rider pair is approaching the hard shared-span limit. */
  regroup = false;
  private regionalWeight = 0;
  /** Current smoothed camera tilt, including regional lift. */
  effectiveAngle: number = INITIAL_GRAPHICS.angle;

  update(riders: readonly RiderState[], aspect: number, dt: number, { angle, zoomAtRest, zoomAtSpeed, riderMaxSpeed,
    mountGallopSpeeds, regionalWeight = 0, regionalLiftPercent = VIEW.regionalLiftPercent }: CameraSettings, ground = 0): void {
    if (riders.length === 0) return;
    const { camera, viewport } = this;
    const bounds = riders.reduce((b, r) => ({
      left: Math.min(b.left, r.x), right: Math.max(b.right, r.x),
      top: Math.min(b.top, r.y), bottom: Math.max(b.bottom, r.y),
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
    viewport.center.x = (bounds.left + bounds.right) / 2;
    viewport.center.y = (bounds.top + bounds.bottom) / 2;
    const restingZoom = Math.min(USER_ZOOM_MAX, Math.max(1, zoomAtRest));
    const speedZoom = Math.min(USER_ZOOM_MAX, Math.max(restingZoom, zoomAtSpeed));
    const shared = riders.length > 1;
    const fit = shared ? requiredSharedZoom(riders, aspect, 0, Infinity) : 0;
    this.regroup = shared && fit > Math.max(HARD_SHARED_ZOOM_MAX, speedZoom) * 0.9;

    const pace = Math.min(1, Math.max(...riders.map(({ vx, vy }, index) =>
      Math.hypot(vx, vy) / (mountGallopSpeeds?.[index] ?? riderMaxSpeed))));
    const blendBySpeed = pace * pace * (3 - 2 * pace);
    const target = restingZoom + (speedZoom - restingZoom) * blendBySpeed;
    const previous = this.currentZoom ?? target;
    const blend = 1 - Math.exp(-Math.max(0, dt) / VIEW.zoomTau);
    // Speed and settings changes ease in both directions. Separation can pull back immediately.
    this.currentZoom = Math.max(fit, previous + (target - previous) * blend);
    viewport.width = viewport.height * aspect;
    viewport.zoom = viewport.height / (this.currentZoom * VIEW.units);
    const x = viewport.center.x / VIEW.units;
    const z = viewport.center.y / VIEW.units;
    const halfSpan = this.currentZoom / 2;
    const weightTarget = Math.max(0, Math.min(1, regionalWeight));
    const weightBlend = 1 - Math.exp(-Math.max(0, dt) / VIEW.regionalLiftTau);
    this.regionalWeight += (weightTarget - this.regionalWeight) * weightBlend;
    this.effectiveAngle = Math.max(12, Math.min(90,
      angle + (90 - angle) * this.regionalWeight * Math.max(0, regionalLiftPercent) / 100));
    const tilt = this.effectiveAngle * Math.PI / 180;
    const sinTilt = Math.sin(tilt);
    const cosTilt = Math.cos(tilt);
    camera.left = -halfSpan * aspect;
    camera.right = halfSpan * aspect;
    camera.top = halfSpan * sinTilt;
    camera.bottom = -camera.top;
    camera.position.set(x, ground + sinTilt * VIEW.cameraDistance, z + cosTilt * VIEW.cameraDistance);
    camera.up.set(0, cosTilt, -sinTilt);
    camera.lookAt(x, ground, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
