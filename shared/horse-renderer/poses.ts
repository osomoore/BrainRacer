import { Group, Euler, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import type { Gait } from './types';

export const GAITS = ['stand', 'walk', 'trot', 'gallop'] as const satisfies readonly Gait[];
export const CYCLES_PER_SECOND: Record<Gait, number> = { stand: 0.7, walk: 1.3, trot: 1.9, gallop: 2.3 };

export interface Joint {
  name: string;
  object: Object3D;
  rest: Quaternion;
  parentBind?: Quaternion;
}

export function fieldRig(names: string[], pivots: Vector3[], parents: number[]) {
  const root = new Group();
  const joints: Joint[] = [];
  for (const [index, name] of names.entries()) {
    const object = new Group();
    object.position.copy(pivots[index]);
    const parentIndex = parents[index];
    if (parentIndex < 0) {
      root.add(object);
    } else {
      object.position.sub(pivots[parentIndex]);
      joints[parentIndex].object.add(object);
    }
    joints.push({ name, object, rest: object.quaternion.clone() });
  }
  return { root, joints };
}

const rotation = new Quaternion();
const euler = new Euler();
const limbDelta = new Matrix4();
const desiredWorld = new Matrix4();
const parentInverse = new Matrix4();

/** Move a weighted helper control by the same world-space delta as its lower-leg bone. */
export function applyJointFollower(
  limb: Object3D, control: Object3D, bindLimbWorld: Matrix4, bindControlWorld: Matrix4,
) {
  limbDelta.multiplyMatrices(limb.matrixWorld, bindLimbWorld.clone().invert());
  desiredWorld.multiplyMatrices(limbDelta, bindControlWorld);
  if (control.parent) parentInverse.copy(control.parent.matrixWorld).invert();
  else parentInverse.identity();
  desiredWorld.premultiply(parentInverse).decompose(control.position, control.quaternion, control.scale);
}

export function poseJoints(joints: Joint[], gait: Gait, cycle: number) {
  const time = cycle * Math.PI * 2;
  for (const { name, object, rest, parentBind } of joints) {
    let pitch = 0;
    let yaw = 0;
    if (name === 'neck') pitch = Math.sin(time - 0.6) * (gait === 'stand' ? 0.035 : 0.10);
    if (name === 'head') pitch = -Math.sin(time - 0.6) * 0.05;
    if (name === 'tail') {
      pitch = Math.sin(time) * 0.10;
      yaw = Math.cos(time) * (gait === 'stand' ? 0.28 : 0.17);
    }
    if (gait !== 'stand' && (name.endsWith('Hip') || name.endsWith('Knee'))) {
      const front = name.startsWith('front');
      const left = name.includes('Left');
      const offset = gait === 'walk'
        ? (front ? 0 : 0.25) + (left ? 0 : 0.5)
        : gait === 'trot' ? (front === left ? 0 : 0.5)
          : (front ? 0 : 0.40) + (left ? 0 : 0.13);
      const wave = time + offset * Math.PI * 2;
      const amplitude = gait === 'walk' ? 0.28 : gait === 'trot' ? 0.48 : 0.70;
      pitch = name.endsWith('Hip')
        ? Math.cos(wave) * amplitude
        : Math.max(0, Math.sin(wave)) * amplitude * (front ? 1.22 : -0.87);
    }
    rotation.setFromEuler(euler.set(pitch, yaw, 0));
    // Apply rig-independent pitches in the parent's bind axes.
    if (parentBind) rotation.premultiply(parentBind.clone().invert()).multiply(parentBind);
    object.quaternion.copy(rest).premultiply(rotation);
  }
}

export function restoreJointBindPose(joints: Joint[]) {
  for (const joint of joints) joint.object.quaternion.copy(joint.rest);
}

export function liftForGait(gait: Gait, cycle: number) {
  if (gait === 'trot') return Math.sin(cycle * Math.PI * 2) ** 2 * 0.025;
  if (gait === 'gallop') return Math.max(0, Math.sin(cycle * Math.PI * 2 - 0.6)) * 0.065;
  return 0;
}
