import {
  AnimationMixer, Box3, BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, Group,
  HalfFloatType, Matrix3, Matrix4, Mesh, NearestFilter, Object3D, Quaternion, RGBAFormat, SkinnedMesh, Vector3,
  type AnimationClip, type MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeFieldModel } from './fieldModels';
import { applyJointFollower, fieldRig, GAITS, liftForGait, poseJoints, restoreJointBindPose, type Joint } from './poses';
import type { Gait, ModelId } from './types';
import kernelcadUrl from './assets/kernelcad.glb?url';
import quaterniusUrl from './assets/quaternius.glb?url';

export const FRAME_STEPS = 16;

export interface BakedHorse {
  geometry: BufferGeometry;
  poses: DataTexture;
  rowCount: number;
  height: number;
  triangles: number;
  bytes: number;
}

export function geometryBytes(geometry: BufferGeometry) {
  return (geometry.index?.array.byteLength ?? 0) + Object.values(geometry.attributes)
    .reduce((total, attribute) => total + ('array' in attribute ? attribute.array.byteLength : 0), 0);
}

function bake(
  geometry: BufferGeometry, height: number,
  sample: (gait: typeof GAITS[number], cycle: number, emit: (index: number, position: Vector3, normal: Vector3) => void) => void,
  normalSeams: readonly number[][] = [],
): BakedHorse {
  const count = geometry.attributes.position.count;
  const width = Math.min(count, 1024);
  const rowCount = Math.ceil(count / width);
  const texHeight = rowCount * GAITS.length * FRAME_STEPS * 2;
  const pixels = new Uint16Array(width * texHeight * 4);
  const pack = DataUtils.toHalfFloat;
  const normalSum = new Vector3();
  for (const [gaitIndex, gait] of GAITS.entries()) {
    for (let frame = 0; frame < FRAME_STEPS; frame++) {
      const offset = (gaitIndex * FRAME_STEPS + frame) * rowCount * width * 8;
      sample(gait, frame / FRAME_STEPS, (index, position, normal) => {
        const pos = offset + index * 4;
        const norm = pos + rowCount * width * 4;
        pixels[pos] = pack(position.x);
        pixels[pos + 1] = pack(position.y);
        pixels[pos + 2] = pack(position.z);
        pixels[norm] = pack(normal.x);
        pixels[norm + 1] = pack(normal.y);
        pixels[norm + 2] = pack(normal.z);
      });
      const normalOffset = offset + rowCount * width * 4;
      for (const seam of normalSeams) {
        normalSum.set(0, 0, 0);
        for (const vertex of seam) {
          const at = normalOffset + vertex * 4;
          normalSum.x += DataUtils.fromHalfFloat(pixels[at]);
          normalSum.y += DataUtils.fromHalfFloat(pixels[at + 1]);
          normalSum.z += DataUtils.fromHalfFloat(pixels[at + 2]);
        }
        normalSum.normalize();
        for (const vertex of seam) {
          const at = normalOffset + vertex * 4;
          pixels[at] = pack(normalSum.x);
          pixels[at + 1] = pack(normalSum.y);
          pixels[at + 2] = pack(normalSum.z);
        }
      }
    }
  }
  // Rendering reads animated normals and part transforms exclusively from the pose atlas.
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('part');
  const poses = new DataTexture(pixels, width, texHeight, RGBAFormat, HalfFloatType);
  poses.magFilter = NearestFilter;
  poses.minFilter = NearestFilter;
  poses.needsUpdate = true;
  return {
    geometry, poses, rowCount, height,
    triangles: (geometry.index?.count ?? count) / 3,
    bytes: geometryBytes(geometry) + pixels.byteLength,
  };
}

function loadField(detailed: boolean) {
  const { geometry, boneNames, pivots, parents } = makeFieldModel(detailed);
  const { root, joints } = fieldRig(boneNames, pivots, parents);
  const bindInverses = pivots.map(pivot => new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  const transforms = pivots.map(() => new Matrix4());
  const normals = pivots.map(() => new Matrix3());
  const p = new Vector3();
  const n = new Vector3();
  const { position, normal, part } = geometry.attributes;
  geometry.computeBoundingBox();
  return bake(geometry, geometry.boundingBox!.max.y, (gait, cycle, emit) => {
    poseJoints(joints, gait, cycle);
    root.updateMatrixWorld(true);
    for (const [index, joint] of joints.entries()) {
      transforms[index].multiplyMatrices(joint.object.matrixWorld, bindInverses[index]);
      normals[index].getNormalMatrix(transforms[index]);
    }
    const lift = liftForGait(gait, cycle);
    for (let index = 0; index < position.count; index++) {
      const bone = part.getX(index);
      p.fromBufferAttribute(position, index).applyMatrix4(transforms[bone]);
      p.y += lift;
      n.fromBufferAttribute(normal, index).applyMatrix3(normals[bone]).normalize();
      emit(index, p, n);
    }
  });
}

const KERNEL_JOINT_NAMES: Record<string, string> = {
  'neck-raise': 'neck', poll: 'head', 'tail-swish': 'tail',
  'front-left-hip': 'frontLeftHip', 'front-left-knee': 'frontLeftKnee',
  'front-right-hip': 'frontRightHip', 'front-right-knee': 'frontRightKnee',
  'back-left-hip': 'backLeftHip', 'back-left-knee': 'backLeftKnee',
  'back-right-hip': 'backRightHip', 'back-right-knee': 'backRightKnee',
};

function colorRole(name: string) {
  if (/muzzle|nostril/.test(name)) return 4;
  if (/eye/.test(name)) return 5;
  if (/mane|tail|hair|forelock/.test(name)) return 1;
  if (/blaze|mark|sock/.test(name)) return 2;
  if (/coat|fur|body|skin|^main|^head|^neck|shin|thigh/.test(name)) return 0;
  return 3;
}

const QUATERNIUS_JOINT_NAMES: Record<string, string> = {
  Neck1: 'neck', Head: 'head', Tail1: 'tail',
  'FrontUpperLeg.L': 'frontLeftHip', 'FrontLowerLeg.L': 'frontLeftKnee',
  'FrontUpperLeg.R': 'frontRightHip', 'FrontLowerLeg.R': 'frontRightKnee',
  'BackLeg.L': 'backLeftHip', 'BackLowerLeg.L': 'backLeftKnee',
  'BackLeg.R': 'backRightHip', 'BackLowerLeg.R': 'backRightKnee',
};

function clipForGait(clips: AnimationClip[], gait: Exclude<Gait, 'trot'>) {
  const name = { stand: 'Idle', walk: 'Walk', gallop: 'Gallop' }[gait];
  const clip = clips.find(candidate => candidate.name.toLowerCase() === name.toLowerCase());
  if (!clip) throw new Error('Missing Quaternius clip: ' + name);
  return clip;
}

interface QuaterniusFollower {
  limb: Object3D;
  control: Object3D;
  bindLimbWorld: Matrix4;
  bindControlWorld: Matrix4;
  bindControlPosition: Vector3;
  bindControlQuaternion: Quaternion;
  bindControlScale: Vector3;
}

/** Flatten the source materials and keep exact triangle topology. Skinning is evaluated once per pose. */
async function loadVendor(source: 'quaternius' | 'kernelcad'): Promise<BakedHorse> {
  const gltf = await new GLTFLoader().loadAsync(source === 'quaternius' ? quaterniusUrl : kernelcadUrl);
  const root = new Group();
  root.add(gltf.scene);
  root.updateMatrixWorld(true);

  const bounds = new Box3().setFromObject(root, true);
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const length = size.z;
  root.scale.setScalar(1 / length);
  root.position.set(-center.x / length, -bounds.min.y / length, -center.z / length);
  root.updateMatrixWorld(true);

  const joints: Joint[] = [];
  const nodes = new Map<string, Object3D>();
  const meshes: { object: Mesh; start: number; normalMatrix: Matrix3 }[] = [];
  const sourceMaterials = new Set<MeshStandardMaterial>();
  const positions: number[] = [];
  const colors: number[] = [];
  const dyes: number[] = [];
  const indices: number[] = [];
  gltf.scene.traverse(object => {
    const sourceName = object.userData.name as string | undefined;
    if (source === 'quaternius' && sourceName) nodes.set(sourceName, object);
    const joint = source === 'kernelcad'
      ? KERNEL_JOINT_NAMES[sourceName?.replace(/^pivot:/, '') ?? '']
      : QUATERNIUS_JOINT_NAMES[sourceName ?? ''];
    if (joint) joints.push({ name: joint, object, rest: object.quaternion.clone(),
      parentBind: object.parent?.getWorldQuaternion(new Quaternion()) });
    if (!(object instanceof Mesh)) return;

    const geometry = object.geometry as BufferGeometry;
    const material = (Array.isArray(object.material) ? object.material[0] : object.material) as MeshStandardMaterial;
    sourceMaterials.add(material);
    const start = positions.length / 3;
    const { position, color } = geometry.attributes;
    const dye = colorRole((source === 'kernelcad' ? object.name : material.name).toLowerCase());
    const base = material.color ?? new Color(1, 1, 1);
    const bindPosition = new Vector3();
    for (let index = 0; index < position.count; index++) {
      object.getVertexPosition(index, bindPosition).applyMatrix4(object.matrixWorld);
      positions.push(bindPosition.x, bindPosition.y, bindPosition.z);
      colors.push(
        (color?.getX(index) ?? 1) * base.r,
        (color?.getY(index) ?? 1) * base.g,
        (color?.getZ(index) ?? 1) * base.b,
      );
      dyes.push(dye);
    }
    const index = geometry.index;
    for (let entry = 0; entry < (index?.count ?? position.count); entry++) {
      indices.push(start + (index?.getX(entry) ?? entry));
    }
    meshes.push({ object, start, normalMatrix: new Matrix3() });
  });

  root.updateMatrixWorld(true);
  const followers: QuaterniusFollower[] = source === 'quaternius' ? [
    ['FrontLowerLeg.L', 'IKFrontLeg.L'], ['FrontLowerLeg.R', 'IKFrontLeg.R'],
    ['BackLowerLeg.L', 'IKBackLeg.L'], ['BackLowerLeg.R', 'IKBackLeg.R'],
  ].map(([limbName, controlName]) => {
    const limb = nodes.get(limbName)!;
    const control = nodes.get(controlName)!;
    return {
      limb, control,
      bindLimbWorld: limb.matrixWorld.clone(), bindControlWorld: control.matrixWorld.clone(),
      bindControlPosition: control.position.clone(), bindControlQuaternion: control.quaternion.clone(),
      bindControlScale: control.scale.clone(),
    };
  }) : [];

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('dye', new BufferAttribute(new Float32Array(dyes), 1));
  geometry.setIndex(indices);

  const mixer = new AnimationMixer(gltf.scene);
  const p = new Vector3();
  const n = new Vector3();
  const tip = new Vector3();
  const rig = new Set(meshes.flatMap(({ object }) => object instanceof SkinnedMesh ? [object.skeleton] : []));
  // The catalog model duplicates face vertices for flat normals. Weld their lighting
  // across the coat and hair, while preserving separate hooves and facial details.
  const seams = new Map<string, number[]>();
  if (source === 'quaternius') {
    dyes.forEach((dye, index) => {
      if (dye > 2) return;
      const at = index * 3;
      const key = [dye, ...positions.slice(at, at + 3).map(value => Math.round(value * 100_000))].join(',');
      const vertices = seams.get(key);
      if (vertices) vertices.push(index);
      else seams.set(key, [index]);
    });
  }
  const result = bake(geometry, size.y / length, (gait, cycle, emit) => {
    mixer.stopAllAction();
    // Procedural poses and authored clips do not animate exactly the same nodes.
    // Restore their shared bind transforms so one gait cannot seed the next one.
    restoreJointBindPose(joints);
    for (const follower of followers) {
      follower.control.position.copy(follower.bindControlPosition);
      follower.control.quaternion.copy(follower.bindControlQuaternion);
      follower.control.scale.copy(follower.bindControlScale);
    }
    if (source === 'quaternius' && gait !== 'trot') {
      const clip = clipForGait(gltf.animations, gait);
      mixer.clipAction(clip).play();
      mixer.setTime(cycle * clip.duration);
    } else {
      poseJoints(joints, gait, cycle);
      if (source === 'quaternius' && gait === 'trot') {
        root.updateMatrixWorld(true);
        for (const follower of followers) {
          applyJointFollower(follower.limb, follower.control, follower.bindLimbWorld, follower.bindControlWorld);
        }
      }
    }
    root.updateMatrixWorld(true);
    for (const skeleton of rig) skeleton.update();
    const lift = source === 'kernelcad' || gait === 'trot' ? liftForGait(gait, cycle) : 0;

    for (const { object, start, normalMatrix } of meshes) {
      const { position, normal } = object.geometry.attributes;
      normalMatrix.getNormalMatrix(object.matrixWorld);
      for (let index = 0; index < position.count; index++) {
        n.fromBufferAttribute(normal, index);
        if (object instanceof SkinnedMesh) {
          tip.fromBufferAttribute(position, index).add(n);
          object.applyBoneTransform(index, tip);
          object.getVertexPosition(index, p);
          n.subVectors(tip, p);
        } else {
          object.getVertexPosition(index, p);
        }
        p.applyMatrix4(object.matrixWorld);
        p.y += lift;
        n.applyMatrix3(normalMatrix).normalize();
        emit(start + index, p, n);
      }
    }
  }, [...seams.values()].filter(vertices => vertices.length > 1));
  mixer.uncacheRoot(gltf.scene);
  for (const { object } of meshes) object.geometry.dispose();
  for (const material of sourceMaterials) material.dispose();
  for (const skeleton of rig) skeleton.dispose();
  return result;
}

export async function loadHorse(model: ModelId) {
  if (model === 'low' || model === 'detail') return loadField(model === 'detail');
  return loadVendor(model);
}
