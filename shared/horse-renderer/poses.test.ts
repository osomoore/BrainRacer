import { describe, expect, test } from 'vitest';
import { Group, Object3D, Quaternion, Vector3 } from 'three';
import { applyJointFollower, poseJoints, restoreJointBindPose, type Joint } from './poses';

describe('procedural joint helpers', () => {
  test('follower carries the control by the lower leg world delta', () => {
    const root = new Group();
    const limb = new Object3D();
    const control = new Object3D();
    control.position.set(1, 0, 0);
    root.add(limb, control);
    root.updateMatrixWorld(true);
    const bindLimb = limb.matrixWorld.clone();
    const bindControl = control.matrixWorld.clone();

    limb.position.set(0, 2, 0);
    limb.rotation.z = Math.PI / 2;
    root.updateMatrixWorld(true);
    applyJointFollower(limb, control, bindLimb, bindControl);
    root.updateMatrixWorld(true);

    const actual = control.getWorldPosition(new Vector3());
    expect(actual.x).toBeCloseTo(0);
    expect(actual.y).toBeCloseTo(3);
    expect(actual.z).toBeCloseTo(0);
    expect(control.getWorldQuaternion(new Quaternion()).z).toBeCloseTo(Math.SQRT1_2);
  });

  test('poseJoints resets mapped bones to their own rest pose at each sample', () => {
    const hip = new Object3D();
    const rest = hip.quaternion.clone();
    const joints: Joint[] = [{ name: 'frontLeftHip', object: hip, rest }];
    poseJoints(joints, 'trot', 0.125);
    const first = hip.quaternion.clone();
    poseJoints(joints, 'walk', 0.5);
    expect(hip.quaternion.equals(rest)).toBe(false);
    restoreJointBindPose(joints);
    expect(hip.quaternion.equals(rest)).toBe(true);
    poseJoints(joints, 'trot', 0.125);
    expect(hip.quaternion.angleTo(first)).toBeLessThan(1e-7);
  });
});
