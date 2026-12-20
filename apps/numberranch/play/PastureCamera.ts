import { OrthographicCamera } from 'three';
import { followAngle } from '../../../src/camera/cameraMath';
import { NUMBERRANCH, PASTURE_VIEW as VIEW } from '../config';
import type { RiderState } from '../logic/rider';
import type { Viewport } from '../logic/view';

const tilt = VIEW.inclineDegrees * Math.PI / 180;
const sinTilt = Math.sin(tilt);
const cosTilt = Math.cos(tilt);

/** The horizontal ground plane and Ranch's rotated viewport have the same projection. */
export class PastureCamera {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 2 * VIEW.cameraDistance);
  readonly viewport: Viewport = {
    center: { x: 0, y: 0 }, width: 0, height: NUMBERRANCH.height,
    zoom: NUMBERRANCH.height / VIEW.verticalSpan, rotation: 0,
  };

  constructor(private heading: number) {}

  update(rider: RiderState, aspect: number, dt: number): void {
    const { camera, viewport } = this;
    this.heading = followAngle(this.heading, rider.angle, dt, VIEW.turnTau, VIEW.maxTurnRad);
    const fx = Math.cos(this.heading);
    const fz = Math.sin(this.heading);
    viewport.rotation = -Math.PI / 2 - this.heading;
    viewport.center.x = rider.x + fx * VIEW.lookAhead;
    viewport.center.y = rider.y + fz * VIEW.lookAhead;
    viewport.width = viewport.height * aspect;
    const x = viewport.center.x / VIEW.units;
    const z = viewport.center.y / VIEW.units;
    const halfSpan = VIEW.verticalSpan / (2 * VIEW.units);
    camera.left = -halfSpan * aspect;
    camera.right = halfSpan * aspect;
    // The inclined camera foreshortens the ground. Compensate so offscreen spawning
    // and screen-space targeting see the exact same ground rectangle as the renderer.
    camera.top = halfSpan * sinTilt;
    camera.bottom = -camera.top;
    camera.position.set(x - fx * cosTilt * VIEW.cameraDistance, sinTilt * VIEW.cameraDistance,
      z - fz * cosTilt * VIEW.cameraDistance);
    camera.up.set(fx * sinTilt, cosTilt, fz * sinTilt);
    camera.lookAt(x, 0, z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
