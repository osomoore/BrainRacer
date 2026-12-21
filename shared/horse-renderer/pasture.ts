import {
  CircleGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, InstancedMesh,
  Mesh, MeshLambertMaterial, Object3D, PlaneGeometry, ShaderMaterial, StaticDrawUsage,
  Float32BufferAttribute, type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../src/core/rng';
import { geometryBytes } from './horseAssets';

export interface PastureProp { x: number; z: number; radius: number }
export interface PastureOptions {
  groundWidth?: number; groundDepth?: number; centerX?: number; centerZ?: number;
  shadowCapacity?: number;
  rocks?: PastureProp[]; cacti?: PastureProp[];
  /** Optional dry-terrain weight (0 grass, 1 dry) sampled in world-space x/z. */
  dryTerrain?: (x: number, z: number) => number;
}

function tint(geometry: BufferGeometry, hex: number) {
  const c = new Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let index = 0; index < colors.length; index += 3) c.toArray(colors, index);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function sceneryGeometry(pieces: BufferGeometry[]) {
  const split = pieces.map(piece => piece.index ? piece.toNonIndexed() : piece);
  const geometry = mergeGeometries(split);
  for (const piece of new Set([...pieces, ...split])) piece.dispose();
  return geometry;
}

export function addPasture(scene: Scene, options: PastureOptions = {}) {
  const { groundWidth = 160, groundDepth = 160, centerX = 0, centerZ = 0,
    shadowCapacity = 202, rocks = [], cacti = [], dryTerrain } = options;
  const rng = new Rng(2323);
  const green = new Color(0x91a75c);
  const ochre = new Color(0xc1b675);
  const meadow = new PlaneGeometry(groundWidth, groundDepth, 64, 64).rotateX(-Math.PI / 2);
  const { position } = meadow.attributes;
  const groundColors: number[] = [];
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index) + centerX;
    const z = position.getZ(index) + centerZ;
    const pathCenter = Math.sin(z * 0.17) * 4.5 - 5;
    const path = Math.exp(-((x - pathCenter) ** 2) / 2.0) * 0.43;
    const patches = Math.sin(x * 0.63 + z * 0.22) * Math.sin(z * 0.68) * 0.13 + rng.next() * 0.13;
    const dry = Math.max(0, Math.min(1, dryTerrain?.(x, z) ?? 0));
    groundColors.push(...green.clone().lerp(ochre, Math.max(dry, patches + path)).toArray());
  }
  meadow.setAttribute('color', new Float32BufferAttribute(groundColors, 3));
  meadow.translate(centerX, 0, centerZ);
  const material = new MeshLambertMaterial({ vertexColors: true });
  const field = new Mesh(meadow, material);
  scene.add(field);

  const tree = sceneryGeometry([
    tint(new CylinderGeometry(0.12, 0.20, 1.85, 5).translate(0, 0.92, 0), 0x765736),
    tint(new IcosahedronGeometry(1.27, 0).scale(1, 0.85, 0.85).translate(0.17, 1.85, 0.05), 0x456435),
    tint(new IcosahedronGeometry(0.87, 0).scale(1, 0.76, 0.90).translate(-0.55, 1.56, 0.20), 0x607d3e),
    tint(new IcosahedronGeometry(0.96, 0).translate(0.35, 2.22, -0.17), 0x6e8845),
  ]);
  const rock = sceneryGeometry([
    tint(new IcosahedronGeometry(0.57, 0).scale(1.35, 0.65, 0.8).translate(0, 0.16, 0), 0xa39b8c),
    tint(new IcosahedronGeometry(0.31, 0).scale(0.9, 0.8, 0.8).translate(-0.48, 0.05, 0.24), 0x8d8a7d),
  ]);
  const cactus = sceneryGeometry([
    tint(new CylinderGeometry(0.095, 0.14, 1.25, 6).translate(0, 0.625, 0), 0x56815a),
    tint(new CylinderGeometry(0.073, 0.087, 0.44, 5).rotateZ(0.75).translate(-0.16, 0.58, 0), 0x5d8b62),
    tint(new CylinderGeometry(0.074, 0.081, 0.42, 5).translate(-0.30, 0.87, 0), 0x6a9260),
    tint(new CylinderGeometry(0.068, 0.079, 0.41, 5).rotateZ(-0.84).translate(0.16, 0.78, 0), 0x54846a),
    tint(new CylinderGeometry(0.065, 0.072, 0.37, 5).translate(0.30, 1.04, 0), 0x6b9a70),
  ]);
  const tuft = sceneryGeometry([
    tint(new ConeGeometry(0.09, 0.30, 3).rotateZ(-0.23).translate(0.08, 0.13, 0), 0x778e47),
    tint(new ConeGeometry(0.07, 0.23, 3).rotateZ(0.47).translate(-0.08, 0.08, 0.01), 0xb7b96b),
  ]);

  const transform = new Object3D();
  const props = [[tree, 105, 'full'], [rock, 135, 'full'], [cactus, 110, 'full'], [tuft, 420, 'tuft']] as const;
  const patches = props.map(([geometry, count, kind]) => {
    const collisionCapacity = geometry === rock ? rocks.length : geometry === cactus ? cacti.length : 0;
    const mesh = new InstancedMesh(geometry, material, Math.max(1, count, collisionCapacity));
    for (let index = 0; index < count; index++) {
      const x = centerX + rng.range(-Math.min(44, groundWidth * .38), Math.min(44, groundWidth * .38));
      let z = centerZ + rng.range(-Math.min(44, groundDepth * .38), Math.min(44, groundDepth * .38));
      if (Math.abs(x) < 2.5 && Math.abs(z) < 2.5) z += 3.4;
      const size = rng.range(0.58, geometry === tree ? 1.50 : 1.28);
      transform.position.set(x, 0, z);
      transform.rotation.y = rng.range(0, Math.PI * 2);
      transform.scale.set(size, size * rng.range(0.85, 1.18), size);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    }
    mesh.instanceMatrix.setUsage(StaticDrawUsage);
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return { mesh, count, kind };
  });

  const installCollisionProps = (mesh: InstancedMesh, list: PastureProp[], geometry: BufferGeometry, heightRatio: number) => {
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox!;
    const footprintRadius = Math.max(
      Math.hypot(bounds.min.x, bounds.min.z), Math.hypot(bounds.min.x, bounds.max.z),
      Math.hypot(bounds.max.x, bounds.min.z), Math.hypot(bounds.max.x, bounds.max.z),
    );
    for (const [index, { x, z, radius }] of list.slice(0, mesh.instanceMatrix.count).entries()) {
      const size = radius / footprintRadius;
      transform.position.set(x, 0, z);
      transform.rotation.set(0, 0, 0);
      transform.scale.set(size, size * heightRatio, size);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return Math.min(list.length, mesh.instanceMatrix.count);
  };
  const rockCount = installCollisionProps(patches[1].mesh, rocks, rock, 0.65);
  const cactusCount = installCollisionProps(patches[2].mesh, cacti, cactus, 1.1);

  const footprints = addPastureShadows(scene, shadowCapacity);
  return {
    ...footprints,
    field,
    bytes: footprints.bytes + geometryBytes(meadow)
      + patches.reduce((total, { mesh }) => total + geometryBytes(mesh.geometry) + mesh.instanceMatrix.array.byteLength, 0),
    setScenery(density: number, inspect: boolean, mode: 'full' | 'tuft' = 'full') {
      for (const [index, { mesh, count, kind }] of patches.entries()) {
        const collisionCount = index === 1 ? rockCount : index === 2 ? cactusCount : 0;
        mesh.count = inspect ? 0 : (kind === 'full' && collisionCount > 0 ? collisionCount : mode === 'tuft' && kind !== 'tuft' ? 0 : Math.round(count * density));
        mesh.computeBoundingSphere();
      }
    },
    dispose() {
      field.removeFromParent(); field.geometry.dispose(); material.dispose();
      for (const { mesh } of patches) { mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); }
      footprints.dispose();
    },
  };
}

/** Soft contact footprints shared by the horse lab and the elevated ranch landscape. */
export function addPastureShadows(scene: Scene, shadowCapacity: number, opacity = 0.42) {
  const transform = new Object3D();
  // A soft contact footprint costs one instanced draw per view and no light-space render pass.
  const shadowGeometry = new CircleGeometry(1, 12).rotateX(-Math.PI / 2);
  const shadowMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { opacity: { value: opacity } },
    vertexShader: `
      varying vec2 local;
      void main() {
        local = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying vec2 local;
      void main() {
        gl_FragColor = vec4(0.13, 0.18, 0.10, opacity * (1. - smoothstep(0.22, 1., length(local))));
      }`,
  });
  const shadows = new InstancedMesh(shadowGeometry, shadowMaterial, shadowCapacity);
  shadows.frustumCulled = false;
  scene.add(shadows);
  return {
    bytes: geometryBytes(shadowGeometry) + shadows.instanceMatrix.array.byteLength,
    shadows,
    moveShadow(index: number, x: number, z: number, angle: number, span: number, length: number, ground = 0) {
      transform.position.set(x + 0.09, ground + 0.008, z - 0.065);
      transform.rotation.y = angle;
      transform.scale.set(span * 0.27, 1, length * 0.59);
      transform.updateMatrix();
      shadows.setMatrixAt(index, transform.matrix);
    },
    dispose() {
      shadows.removeFromParent();
      shadows.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
