import {
  BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, Float32BufferAttribute, Group,
  IcosahedronGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, Object3D, PlaneGeometry,
  Raycaster, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector2, type BufferGeometry, type Camera, type Scene,
} from 'three';
import { addPastureShadows } from '../../../shared/horse-renderer/pasture';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../../src/core/rng';
import { PASTURE_VIEW } from '../config';
import { landmarkRadius, type ProceduralTerrain } from '../logic/proceduralTerrain';
import type { Circle, Vec2 } from '../logic/types';

const units = PASTURE_VIEW.units;
const CHUNK = 1250;
const STEP = 44;
const MARGIN = 1600;

function combine(parts: BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

function cactusGeometry() {
  return combine([
    new CylinderGeometry(0.17, 0.23, 1.45, 6).translate(0, 0.72, 0),
    new CylinderGeometry(0.09, 0.10, 0.41, 5).rotateZ(1.02).translate(-0.22, 0.59, 0),
    new CylinderGeometry(0.08, 0.10, 0.47, 5).rotateZ(0.16).translate(-0.38, 0.88, 0),
    new CylinderGeometry(0.08, 0.10, 0.37, 5).rotateZ(-1.0).translate(0.20, 0.85, 0),
    new CylinderGeometry(0.08, 0.09, 0.35, 5).rotateZ(-0.14).translate(0.35, 1.08, 0),
  ]);
}

function sandstone<T extends BufferGeometry>(geometry: T): T {
  const xyz = geometry.attributes.position;
  const colors = new Float32Array(xyz.count * 3);
  const bands = [0.62, 0.83, 0.72, 0.94, 0.78, 1];
  for (let i = 0; i < xyz.count; i++) {
    const height = xyz.getY(i);
    const layer = bands[Math.max(0, Math.floor((height + 0.4) * 2.2)) % bands.length];
    xyz.setZ(i, xyz.getZ(i) * (1 + 0.13 * Math.cos(height * 4)));
    colors.set([layer, layer * 0.91, layer * 0.82], 3 * i);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function gravelTexture() {
  const edge = 128;
  const data = new Uint8Array(edge * edge * 4);
  const rng = new Rng(91837);
  for (let y = 0; y < edge; y++) {
    for (let x = 0; x < edge; x++) {
      const i = (y * edge + x) * 4;
      const pockets = Math.sin(x * Math.PI / 16 + Math.sin(y * Math.PI / 32))
        * Math.cos(y * Math.PI / 32 - Math.sin(x * Math.PI / 32));
      const value = Math.round(235 + pockets * 8 - rng.range(0, 22));
      data.set([value, value, value, 255], i);
    }
  }
  const texture = new DataTexture(data, edge, edge);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function naturalArch() {
  const arch = new TorusGeometry(1.26, 0.33, 5, 12, Math.PI);
  const vertices = arch.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    vertices.setXYZ(i, x * 1.08 + y * 0.19, y * (1.25 + x * 0.15) + 0.06,
      z * (1.08 + 0.27 * Math.cos(x * 4)) + 0.16 * Math.sin(x * 3));
  }
  return sandstone(arch);
}

/** Solid footprints match the visible landmark bases, with a clear opening under each arch. */
export function landscapeObstacles(terrain: ProceduralTerrain): Circle[] {
  const obstacles = terrain.water.map(pond => ({ ...pond, radius: pond.radius * .68 }));
  for (const { x, y, kind, scale, angle } of terrain.scenery) {
    const radius = landmarkRadius(kind, scale);
    if (radius) obstacles.push({ x, y, radius });
    if (kind === 'arch') {
      for (const side of [-1, 1]) {
        const offset = side * scale * units * 1.30;
        obstacles.push({ x: x + Math.cos(angle) * offset, y: y - Math.sin(angle) * offset,
          radius: scale * units * .34 });
      }
    }
  }
  return obstacles;
}

export function addProceduralLandscape(scene: Scene, terrain: ProceduralTerrain) {
  const group = new Group();
  scene.add(group);
  const ground: Mesh[] = [];
  const gravel = gravelTexture();
  const material = new MeshLambertMaterial({ vertexColors: true, map: gravel });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 ranchGround;\nvarying float ranchFace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ranchGround = (modelMatrix * vec4(position, 1.0)).xyz;
        ranchFace = 1.0 - smoothstep(0.58, 0.82, normal.y);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 ranchGround;\nvarying float ranchFace;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float seam = ranchGround.y + sin(ranchGround.x * 0.48 + ranchGround.z * 0.28) * 0.13;
        float lamina = smoothstep(0.39, 0.63, fract(seam * 1.56));
        float shelf = smoothstep(0.43, 0.77, fract(seam * 0.43 + 0.25));
        vec3 strata = mix(vec3(0.68, 0.61, 0.64), vec3(1.22, 1.23, 1.12), shelf);
        diffuseColor.rgb *= mix(vec3(1.0), strata * (0.9 + 0.17 * lamina), ranchFace);
      `);
  };
  const color = new Color();
  const westHaze = new Color(0xc4c5a1);
  const eastHaze = new Color(0xe4b389);
  const hazeTint = new Color();
  for (let y = -MARGIN; y < terrain.height + MARGIN; y += CHUNK) {
    for (let x = -MARGIN; x < terrain.width + MARGIN; x += CHUNK) {
      const width = Math.min(CHUNK, terrain.width + MARGIN - x);
      const height = Math.min(CHUNK, terrain.height + MARGIN - y);
      const columns = Math.ceil(width / STEP);
      const rows = Math.ceil(height / STEP);
      const mesh = new PlaneGeometry(width / units, height / units, columns, rows).rotateX(-Math.PI / 2);
      const positions = mesh.attributes.position;
      const colors = new Float32Array(positions.count * 3);
      for (let i = 0; i < positions.count; i++) {
        const wx = x + width / 2 + positions.getX(i) * units;
        const wy = y + height / 2 + positions.getZ(i) * units;
        positions.setY(i, terrain.heightAt(wx, wy) / units);
        mesh.attributes.uv.setXY(i, wx / 960, wy / 960);
        color.setRGB(...terrain.colorAt(wx, wy), SRGBColorSpace);
        const outside = Math.max(-wx, wx - terrain.width, -wy, wy - terrain.height, 0);
        if (outside > 0) {
          hazeTint.copy(westHaze).lerp(eastHaze, terrain.blendAt(wx, wy));
          color.lerp(hazeTint, Math.min(.8, outside / MARGIN) * .64);
        }
        color.toArray(colors, i * 3);
      }
      mesh.setAttribute('color', new Float32BufferAttribute(colors, 3));
      mesh.computeVertexNormals();
      // Reconstruct border normals from the shared height field. Otherwise each
      // patch averages only the triangles on its own side of a cliff seam.
      const normals = mesh.attributes.normal;
      for (let row = 0; row <= rows; row++) {
        const step = row === 0 || row === rows ? 1 : columns;
        for (let col = 0; col <= columns; col += step) {
          const index = row * (columns + 1) + col;
          const wx = x + width / 2 + positions.getX(index) * units;
          const wy = y + height / 2 + positions.getZ(index) * units;
          const nx = terrain.heightAt(wx - STEP / 2, wy) - terrain.heightAt(wx + STEP / 2, wy);
          const nz = terrain.heightAt(wx, wy - STEP / 2) - terrain.heightAt(wx, wy + STEP / 2);
          const inverseLength = 1 / Math.hypot(nx, STEP, nz);
          normals.setXYZ(index, nx * inverseLength, STEP * inverseLength, nz * inverseLength);
        }
      }
      mesh.computeBoundingSphere();
      const patch = new Mesh(mesh, material);
      patch.position.set((x + width / 2) / units, 0, (y + height / 2) / units);
      ground.push(patch);
      group.add(patch);
    }
  }

  const paint = new MeshLambertMaterial();
  const layeredPaint = new MeshLambertMaterial({ vertexColors: true, map: gravel });
  const transform = new Object3D();
  type Prop = { x: number; y: number; scale: number; angle: number; tint: number };
  const natural = terrain.scenery;
  const shapes = [
    { geometry: combine([
      new IcosahedronGeometry(0.53, 0).scale(1.18, 0.63, 0.85).translate(-0.19, 0.19, 0),
      new IcosahedronGeometry(0.37, 0).scale(0.86, 0.68, 1).translate(0.31, 0.10, 0.19),
    ]), props: natural.filter(p => p.kind === 'scrub'), detail: true },
    { geometry: combine([
      new ConeGeometry(0.13, 0.46, 3).rotateZ(-0.27).translate(0.09, 0.19, 0),
      new ConeGeometry(0.11, 0.35, 3).rotateZ(0.48).translate(-0.12, 0.14, 0.02),
      new ConeGeometry(0.10, 0.39, 3).rotateX(0.51).translate(0, 0.14, 0.08),
    ]), props: natural.filter(p => p.kind === 'grass'), detail: true },
    { geometry: combine([
      new IcosahedronGeometry(0.79, 0).scale(1, 0.84, 1.04).translate(0.10, 1.63, 0.02),
      new IcosahedronGeometry(0.57, 0).scale(1, 0.79, 1.06).translate(-0.49, 1.32, 0.01),
      new IcosahedronGeometry(0.57, 0).scale(1.18, 0.93, 0.98).translate(0.48, 1.57, 0.20),
    ]), props: natural.filter(p => p.kind === 'tree'), detail: true },
    { geometry: new CylinderGeometry(0.15, 0.23, 1.5, 5).translate(0, 0.75, 0),
      props: natural.filter(p => p.kind === 'tree').map(p => ({ ...p, tint: 0x765334 })), detail: true },
    { geometry: sandstone(new CylinderGeometry(0.06, 0.57, 4.3, 6, 9)
      .rotateZ(-.075).translate(.17, 2.05, 0)),
      props: natural.filter(p => p.kind === 'spire'), detail: false },
    { geometry: combine([
      sandstone(new CylinderGeometry(.21, .64, 2.3, 7, 7).toNonIndexed().translate(0, 1.05, 0)),
      sandstone(new IcosahedronGeometry(.78, 0).scale(1, .53, .82).translate(.14, 2.32, .02)),
    ]), props: natural.filter(p => p.kind === 'hoodoo'), detail: false },
    { geometry: combine([
      sandstone(new CylinderGeometry(.31, .60, 1.65, 6, 5).toNonIndexed().translate(0, .75, 0)),
      sandstone(new IcosahedronGeometry(1.08, 1).scale(1.1, .71, .81)
        .rotateZ(.28).translate(.28, 2.12, -.04)),
    ]), props: natural.filter(p => p.kind === 'balanced'), detail: false },
    { geometry: naturalArch(),
      props: natural.filter(p => p.kind === 'arch'), detail: false },
    { geometry: new IcosahedronGeometry(1, 0).scale(0.95, 0.57, 0.8).translate(0, 0.26, 0),
      props: terrain.rocks.map(({ x, y, radius }): Prop => ({
        x, y, scale: radius / units, angle: x * 0.02,
        tint: terrain.regionAt(x, y) === 'scrubland' ? 0x8d8373 : 0xb16d4f,
      })), detail: false },
    { geometry: cactusGeometry(),
      props: terrain.cacti.map(({ x, y, radius }): Prop => ({
        x, y, scale: radius / units * 2.3, angle: y * 0.03, tint: 0x5b7746,
      })), detail: false },
  ];
  const batches = shapes.map(({ geometry, props, detail }) => {
    const mesh = new InstancedMesh(geometry, geometry.hasAttribute('color') ? layeredPaint : paint, props.length);
    props.forEach(({ x, y, scale, angle, tint }, index) => {
      transform.position.set(x / units, terrain.heightAt(x, y) / units, y / units);
      transform.rotation.set(0, angle, 0);
      const variation = 1 + 0.24 * Math.sin(x * 0.11 + y * 0.027);
      transform.scale.set(scale, scale * variation, scale * (2 - variation));
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      mesh.setColorAt(index, color.setHex(tint));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return { mesh, props, detail };
  });

  const fixedAnchors = shapes.filter(shape => !shape.detail).flatMap(shape => shape.props);
  const anchored = [...fixedAnchors, ...shapes[2].props];
  const vegetationShadows = addPastureShadows(scene, anchored.length, 0.28);
  anchored.forEach(({ x, y, scale, angle }, index) => vegetationShadows.moveShadow(index,
    x / units + 0.09, y / units + 0.03, angle, scale * 2.4, scale * 1.5,
    terrain.heightAt(x, y) / units + 0.02));
  vegetationShadows.shadows.instanceMatrix.needsUpdate = true;

  const waterGeometry = new CircleGeometry(1, 22).rotateX(-Math.PI / 2);
  const waterVertices = waterGeometry.attributes.position;
  const waterColors = new Float32Array(waterVertices.count * 3);
  const waterTint = new Color();
  for (let i = 0; i < waterVertices.count; i++) {
    const angle = Math.atan2(waterVertices.getZ(i), waterVertices.getX(i));
    const irregular = 1 + 0.09 * Math.cos(3 * angle) + 0.035 * Math.sin(7 * angle);
    waterVertices.setX(i, waterVertices.getX(i) * irregular);
    waterVertices.setZ(i, waterVertices.getZ(i) * irregular);
    waterTint.setHex(i ? 0x9fb49a : 0x407f85).toArray(waterColors, i * 3);
  }
  waterGeometry.setAttribute('color', new Float32BufferAttribute(waterColors, 3));
  const water = new InstancedMesh(waterGeometry, new MeshLambertMaterial({ vertexColors: true }), terrain.water.length);
  terrain.water.forEach(({ x, y, radius }, index) => {
    transform.position.set(x / units, (terrain.heightAt(x, y) + 17) / units, y / units);
    transform.rotation.set(0, 0, 0);
    transform.scale.set(radius * .85 / units, 1, radius * .85 / units);
    transform.updateMatrix();
    water.setMatrixAt(index, transform.matrix);
  });
  water.computeBoundingSphere();
  group.add(water);

  // Ranch perimeter rails sit on the exact terrain collision inset and follow its sampled grade.
  const fencePosts: Vec2[] = [];
  const fenceRails: { a: Vec2; b: Vec2; level: number }[] = [];
  const spacing = 180;
  for (const { ax, ay, bx, by } of terrain.cliffs) {
    const a = { x: ax, y: ay };
    const b = { x: bx, y: by };
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.ceil(length / spacing);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const point = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (i < count) fencePosts.push(point);
      if (i > 0) {
        const prevT = (i - 1) / count;
        const prev = { x: a.x + (b.x - a.x) * prevT, y: a.y + (b.y - a.y) * prevT };
        fenceRails.push({ a: prev, b: point, level: 0.52 }, { a: prev, b: point, level: 1.12 });
      }
    }
  }
  const fenceWood = new MeshLambertMaterial({ color: 0x76502f });
  const postWood = new MeshLambertMaterial({ color: 0xd5a270 });
  const postGeometry = new CylinderGeometry(0.12, 0.14, 1.35, 6).translate(0, 0.675, 0);
  const posts = new InstancedMesh(postGeometry, postWood, fencePosts.length);
  fencePosts.forEach(({ x, y }, index) => {
    transform.position.set(x / units, terrain.heightAt(x, y) / units, y / units);
    transform.rotation.set(0, 0, 0);
    transform.scale.set(1, 1, 1);
    transform.updateMatrix();
    posts.setMatrixAt(index, transform.matrix);
  });
  posts.computeBoundingSphere();
  posts.name = 'Ranch fence posts';
  group.add(posts);
  const railGeometry = new BoxGeometry(1, 0.09, 0.13);
  const rails = new InstancedMesh(railGeometry, fenceWood, fenceRails.length);
  fenceRails.forEach(({ a, b, level }, index) => {
    const ax = a.x / units, az = a.y / units;
    const bx = b.x / units, bz = b.y / units;
    const ay = terrain.heightAt(a.x, a.y) / units + level;
    const by = terrain.heightAt(b.x, b.y) / units + level;
    transform.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    transform.rotation.set(0, -Math.atan2(bz - az, bx - ax), Math.atan2(by - ay, Math.hypot(bx - ax, bz - az)));
    transform.scale.set(Math.hypot(bx - ax, by - ay, bz - az), 1, 1);
    transform.updateMatrix();
    rails.setMatrixAt(index, transform.matrix);
  });
  rails.computeBoundingSphere();
  rails.name = 'Ranch fence rails';
  group.add(rails);

  const pointer = new Vector2();
  const raycaster = new Raycaster();
  return {
    group,
    shadowBytes: vegetationShadows.bytes + gravel.image.width * gravel.image.height * 4,
    setShadows(visible: boolean): void { vegetationShadows.shadows.visible = visible; },
    dispose(): void {
      vegetationShadows.dispose();
      gravel.dispose();
      posts.dispose();
      rails.dispose();
      postGeometry.dispose();
      railGeometry.dispose();
      fenceWood.dispose();
      postWood.dispose();
    },
    setScenery(density: number): void {
      vegetationShadows.shadows.count = fixedAnchors.length + Math.floor(shapes[2].props.length * density);
      for (const { mesh, props, detail } of batches) {
        if (detail) mesh.count = Math.floor(props.length * density);
      }
    },
    pointAt(camera: Camera, x: number, y: number): Vec2 | null {
      pointer.set(x * 2 - 1, 1 - y * 2);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(ground, false)[0];
      return hit ? { x: hit.point.x * units, y: hit.point.z * units } : null;
    },
  };
}
