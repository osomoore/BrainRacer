import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, Float32BufferAttribute, Group,
  IcosahedronGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, Object3D, PlaneGeometry,
  Raycaster, RepeatWrapping, SRGBColorSpace, TorusGeometry, Vector2, type BufferAttribute, type Camera, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addPastureShadows } from '../../../shared/horse-renderer/pasture';
import { Rng } from '../../../src/core/rng';
import { PASTURE_VIEW, WORLD_STREAM } from '../config';
import type { ExpandedTerrain } from '../logic/expandedTerrain';
import { REGION_ORIGIN, WATER_BRIDGE_HALF_WIDTH, type WorldWaterKind } from '../logic/worldWater';
import type { Segment, Vec2 } from '../logic/types';

const units = PASTURE_VIEW.units;
const STEP = 44;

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

/** Keep geometry and GPU resources within the active chunk window. */
export function addProceduralLandscape(scene: Scene, terrain: ExpandedTerrain) {
  const group = new Group();
  group.name = 'Ranch streamed landscape';
  scene.add(group);
  const gravel = gravelTexture();
  const groundMaterial = new MeshLambertMaterial({ vertexColors: true, map: gravel });
  const propMaterial = new MeshLambertMaterial();
  const layeredMaterial = new MeshLambertMaterial({ vertexColors: true });
  const waterMaterial = new MeshLambertMaterial({ vertexColors: true });
  waterMaterial.onBeforeCompile = shader => {
    shader.uniforms.regionWidth = { value: terrain.regionSize };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 waterPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nwaterPoint = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      varying vec2 waterPoint;
      uniform float regionWidth;
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 road = mod(waterPoint + regionWidth * .5, regionWidth) - regionWidth * .5;
      bool northSouth = abs(road.x) < abs(road.y);
      float across = northSouth ? road.x : road.y;
      float along = northSouth ? waterPoint.y : waterPoint.x;
      if (abs(across) <= ${WATER_BRIDGE_HALF_WIDTH.toFixed(1)}) {
        float plank = floor(along / 29.0);
        float boardShade = fract(sin(plank * 82.31) * 174.39);
        float grain = sin(along * .61 + 1.75 * sin(across * .03 + plank));
        vec3 woodColor = vec3(.43, .23, .112) * (.91 + .27 * boardShade + .07 * grain);
        float seam = smoothstep(.018, .09, fract(along / 29.0));
        float edge = smoothstep(170.0, 192.0, abs(across));
        diffuseColor.rgb = mix(woodColor * mix(.55, 1.0, seam), vec3(.27, .136, .064), edge);
      } else {
        float ripple = sin(waterPoint.x * .041 + waterPoint.y * .078 + 1.5 * sin(waterPoint.x * .016));
        float broken = sin(waterPoint.x * .037 - waterPoint.y * .012);
        diffuseColor.rgb *= .99 + smoothstep(.8, 1.0, ripple) * smoothstep(.11, .7, broken) * .15;
      }
    `);
  };
  const postGeometry = new CylinderGeometry(.105, .135, 1.3, 5).translate(0, .65, 0);
  const postMaterial = new MeshLambertMaterial({ color: 0xc79460 });
  const shapes = {
    cactus: cactusGeometry(),
    spire: sandstone(new CylinderGeometry(.06, .57, 4.3, 6, 8).rotateZ(-.075).translate(.17, 2.05, 0)),
    hoodoo: combine([
      sandstone(new CylinderGeometry(.21, .64, 2.3, 7, 6).toNonIndexed().translate(0, 1.05, 0)),
      sandstone(new IcosahedronGeometry(.78, 0).scale(1, .53, .82).translate(.14, 2.32, .02)),
    ]),
    balanced: combine([
      sandstone(new CylinderGeometry(.31, .60, 1.65, 6, 4).toNonIndexed().translate(0, .75, 0)),
      sandstone(new IcosahedronGeometry(1.08, 1).scale(1.1, .71, .81).rotateZ(.28).translate(.28, 2.12, -.04)),
    ]),
    arch: naturalArch(),
    tree: combine([
      new IcosahedronGeometry(.79, 0).scale(1, .84, 1.04).translate(.1, 1.63, .02),
      new IcosahedronGeometry(.57, 0).translate(-.49, 1.32, .01),
      new CylinderGeometry(.15, .23, 1.5, 5).toNonIndexed().translate(0, .75, 0),
    ]),
    grass: combine([
      new ConeGeometry(.13, .46, 3).rotateZ(-.27).translate(.09, .19, 0),
      new ConeGeometry(.11, .35, 3).rotateZ(.48).translate(-.12, .14, .02),
    ]),
    scrub: new IcosahedronGeometry(.55, 0).scale(1.17, .69, .85).translate(0, .24, 0),
    rock: new IcosahedronGeometry(1, 0).scale(.95, .57, .8).translate(0, .26, 0),
  };
  const railGeometry = new BoxGeometry(1, .08, .12);
  const railMaterial = new MeshLambertMaterial({ color: 0x9b7048 });
  const color = new Color();
  type Shadow = { x: number; y: number; h: number; angle: number; scale: number; tree: boolean };
  const chunks = new Map<string, { group: Group; ground: Mesh; optionalFence: Group; anchors: Shadow[];
    detail: { mesh: InstancedMesh; count: number }[]; bytes: number; meshes: number }>();
  const maxShadows = (2 * WORLD_STREAM.maxRenderRadius + 1) ** 2 * 40 * 2;
  const contactShadows = addPastureShadows(scene, maxShadows, .28);
  let shadowDirty = true;
  let queue: { x: number; y: number }[] = [];
  let windowKey = '';
  const chunkSize = WORLD_STREAM.chunkSize;
  const sharedShapes = new Set<BufferGeometry>([...Object.values(shapes), railGeometry, postGeometry]);
  let fences = false;
  let density = 1;
  let totalBytes = 0;
  let totalMeshes = 0;
  const keyAt = (cx: number, cy: number) => `${cx},${cy}`;

  function buildChunk(cx: number, cy: number): void {
    const key = keyAt(cx, cy);
    if (chunks.has(key)) return;
    const x = cx * chunkSize, y = cy * chunkSize;
    const width = chunkSize, height = chunkSize;
    const data = terrain.chunkAt(cx, cy);
    const chunkGroup = new Group();
    chunkGroup.name = `Ranch chunk ${key}`;
    chunkGroup.position.set(x / units, 0, y / units);
    const columns = Math.ceil(width / STEP), rows = Math.ceil(height / STEP);
    const geometry = new PlaneGeometry(width / units, height / units, columns, rows).rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const wx = x + width / 2 + positions.getX(i) * units;
      const wy = y + height / 2 + positions.getZ(i) * units;
      positions.setY(i, terrain.heightAt(wx, wy) / units);
      geometry.attributes.uv.setXY(i, wx / 960, wy / 960);
    }
    const stride = columns + 1;
    const spacing = width / columns;
    for (let i = 0; i < positions.count; i++) {
      const wx = x + width / 2 + positions.getX(i) * units;
      const wy = y + height / 2 + positions.getZ(i) * units;
      const h = positions.getY(i) * units;
      const grade = (neighbor: number) => Math.abs(positions.getY(neighbor) * units - h) / spacing;
      const slope = Math.max(
        i % stride ? grade(i - 1) : 0, i % stride < columns ? grade(i + 1) : 0,
        i >= stride ? grade(i - stride) : 0, i + stride < positions.count ? grade(i + stride) : 0,
      );
      color.setRGB(...terrain.colorAt(wx, wy, slope, h), SRGBColorSpace).toArray(colors, i * 3);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const ground = new Mesh(geometry, groundMaterial);
    ground.position.set(width / (2 * units), 0, height / (2 * units));
    chunkGroup.add(ground);
    {
      const waterPositions: number[] = [];
      const waterColors: number[] = [];
      const waterUVs: number[] = [];
      const regionSize = terrain.regionSize;
      const originX = REGION_ORIGIN.x + Math.floor((x - REGION_ORIGIN.x) / regionSize) * regionSize;
      const originY = REGION_ORIGIN.y + Math.floor((y - REGION_ORIGIN.y) / regionSize) * regionSize;
      const waterIndices: number[] = [];
      const colorFor = (kind: WorldWaterKind) => {
        if (kind === 'deep') return 0x236473;
        if (kind === 'swim' || kind === 'bridge') return 0x4c9a9c;
        return 0x69a9a1;
      };
      type SurfacePoint = { x: number; y: number; h: number; kind: WorldWaterKind };
      const vertices: SurfacePoint[] = Array.from({ length: positions.count }, (_, i) => {
        const wx = x + width / 2 + positions.getX(i) * units;
        const wy = y + height / 2 + positions.getZ(i) * units;
        return { x: wx, y: wy, h: positions.getY(i), kind: terrain.waterAt(wx, wy) };
      });
      function coast(a: SurfacePoint, b: SurfacePoint): SurfacePoint {
        let lo = 0, hi = 1;
        for (let step = 0; step < 4; step++) {
          const t = (lo + hi) / 2;
          const kind = terrain.waterAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
          if ((a.kind === 'dry') === (kind === 'dry')) lo = t;
          else hi = t;
        }
        const t = (lo + hi) / 2;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
          h: a.h + (b.h - a.h) * t, kind: a.kind === 'dry' ? b.kind : a.kind };
      }
      function overlay(a: SurfacePoint, b: SurfacePoint, c: SurfacePoint): void {
        if (a.kind === 'dry' && b.kind === 'dry' && c.kind === 'dry') return;
        const triangle = [a, b, c];
        const polygon: SurfacePoint[] = [];
        for (let i = 0; i < 3; i++) {
          const p = triangle[i], q = triangle[(i + 1) % 3];
          if (p.kind !== 'dry') polygon.push(p);
          if ((p.kind === 'dry') !== (q.kind === 'dry')) polygon.push(coast(p, q));
        }
        const start = waterPositions.length / 3;
        const mx = polygon.reduce((n, p) => n + p.x, 0) / polygon.length;
        const my = polygon.reduce((n, p) => n + p.y, 0) / polygon.length;
        const kind = terrain.waterAt(mx, my);
        const tint = colorFor(kind === 'dry' ? polygon[0].kind : kind);
        for (const p of polygon) {
          waterPositions.push((p.x - x) / units, p.h + .048, (p.y - y) / units);
          waterUVs.push(p.x - originX, p.y - originY);
          const grain = p.kind === 'bridge' ? 1 : 1 + .09 * Math.sin(p.x / 143 + Math.sin(p.y / 115));
          color.setHex(tint).multiplyScalar(grain);
          waterColors.push(color.r, color.g, color.b);
        }
        for (let i = 1; i < polygon.length - 1; i++) waterIndices.push(start, start + i, start + i + 1);
      }
      for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
        const vertex = row * stride + col;
        const a = vertices[vertex], b = vertices[vertex + 1], c = vertices[vertex + stride], d = vertices[vertex + stride + 1];
        overlay(a, c, b);
        overlay(c, d, b);
      }
      if (waterIndices.length) {
        const overlayGeometry = new BufferGeometry();
        overlayGeometry.setAttribute('position', new Float32BufferAttribute(waterPositions, 3));
        overlayGeometry.setAttribute('uv', new Float32BufferAttribute(waterUVs, 2));
        overlayGeometry.setAttribute('color', new Float32BufferAttribute(waterColors, 3));
        overlayGeometry.setIndex(waterIndices);
        overlayGeometry.computeVertexNormals();
        chunkGroup.add(new Mesh(overlayGeometry, waterMaterial));
      }
    }
    type Prop = { x: number; y: number; scale: number; angle: number; tint: number; kind: keyof typeof shapes };
    const objects: Prop[] = [
      ...data.scenery,
      ...data.rocks.map(p => ({ ...p, scale: p.radius / units, angle: p.x * .02, tint: 0xb16d4f, kind: 'rock' as const })),
      ...data.cacti.map(p => ({ ...p, scale: p.radius / units * 2.3, angle: p.x * .02, tint: 0x5b7746, kind: 'cactus' as const })),
    ];
    const detail: { mesh: InstancedMesh; count: number }[] = [];
    const anchors: Shadow[] = [];
    const transform = new Object3D();
    for (const kind of new Set(objects.map(p => p.kind))) {
      const props = objects.filter(p => p.kind === kind);
      const shape = shapes[kind];
      const mesh = new InstancedMesh(shape, shape.hasAttribute('color') ? layeredMaterial : propMaterial, props.length);
      props.forEach((p, i) => {
        const h = terrain.heightAt(p.x, p.y) / units;
        transform.position.set((p.x - x) / units, h, (p.y - y) / units);
        if (kind !== 'grass' && kind !== 'scrub') anchors.push({ ...p, h, tree: kind === 'tree' });
        transform.rotation.set(0, p.angle, 0);
        transform.scale.setScalar(p.scale);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.setColorAt(i, color.setHex(p.tint));
      });
      mesh.computeBoundingSphere();
      if (kind === 'grass' || kind === 'scrub' || kind === 'tree') {
        detail.push({ mesh, count: props.length });
        mesh.count = Math.floor(props.length * density);
      }
      chunkGroup.add(mesh);
    }

    function addFence(segments: readonly Segment[], owner: Group) {
      if (!segments.length) return;
      const rails = new InstancedMesh(railGeometry, railMaterial, segments.length * 2);
      const posts = new InstancedMesh(postGeometry, postMaterial, segments.length);
      segments.forEach(({ ax, ay, bx, by }, i) => {
        const dx = (bx - ax) / units, dz = (by - ay) / units, length = Math.hypot(dx, dz);
        const a = terrain.heightAt(ax, ay) / units, b = terrain.heightAt(bx, by) / units;
        transform.position.set((ax - x) / units, a, (ay - y) / units);
        transform.rotation.set(0, 0, 0);
        transform.scale.setScalar(1);
        transform.updateMatrix();
        posts.setMatrixAt(i, transform.matrix);
        for (let level = 0; level < 2; level++) {
          transform.position.set(((ax + bx) / 2 - x) / units, (a + b) / 2 + .43 + level * .52, ((ay + by) / 2 - y) / units);
          transform.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(b - a, length));
          transform.scale.set(Math.hypot(length, b - a), 1, 1);
          transform.updateMatrix();
          rails.setMatrixAt(i * 2 + level, transform.matrix);
        }
      });
      posts.name = 'Ranch fence posts';
      rails.name = 'Ranch fence rails';
      owner.add(rails, posts);
    }

    addFence(data.cliffs, chunkGroup);
    const optionalFence = new Group();
    optionalFence.visible = fences;
    addFence(data.populatedFences ?? [], optionalFence);
    if (optionalFence.children.length) chunkGroup.add(optionalFence);
    group.add(chunkGroup);
    let bytes = 0, meshes = 0;
    chunkGroup.traverse(object => {
      if (object instanceof Mesh) {
        meshes++;
        if (!sharedShapes.has(object.geometry)) {
          for (const attribute of Object.values(object.geometry.attributes) as BufferAttribute[]) bytes += attribute.array.byteLength;
          bytes += object.geometry.index?.array.byteLength ?? 0;
        }
        if (object instanceof InstancedMesh) bytes += object.instanceMatrix.array.byteLength + (object.instanceColor?.array.byteLength ?? 0);
      }
    });
    chunks.set(key, { group: chunkGroup, ground, optionalFence, detail, anchors, bytes, meshes });
    totalBytes += bytes;
    totalMeshes += meshes;
    shadowDirty = true;
  }

  function disposeChunk(chunk: { group: Group; bytes: number; meshes: number }): void {
    totalBytes -= chunk.bytes;
    totalMeshes -= chunk.meshes;
    chunk.group.traverse(object => {
      if (!(object instanceof Mesh)) return;
      if (object instanceof InstancedMesh) object.dispose();
      if (!sharedShapes.has(object.geometry)) object.geometry.dispose();
    });
    group.remove(chunk.group);
  }

  function update(centres: readonly { x: number; y: number }[], options: { budget: number; fences: boolean; radius: number }): void {
    if (options.fences !== fences) {
      fences = options.fences;
      for (const chunk of chunks.values()) chunk.optionalFence.visible = fences;
    }
    const radius = options.radius;
    const windows = centres.map(({ x, y }) => ({ cx: Math.floor(x / chunkSize), cy: Math.floor(y / chunkSize) }));
    const { cx, cy } = windows[0];
    const key = `${windows.map(w => `${w.cx},${w.cy}`).join(';')},${radius}`;
    if (key !== windowKey) {
      windowKey = key;
      queue = [];
      shadowDirty = true;
      const wanted = new Map<string, { x: number; y: number }>();
      for (const w of windows) for (let oy = -radius; oy <= radius; oy++) for (let ox = -radius; ox <= radius; ox++) {
        const x = w.cx + ox, y = w.cy + oy;
        if (!chunks.has(keyAt(x, y))) wanted.set(keyAt(x, y), { x, y });
      }
      queue = [...wanted.values()];
      const distance = (p: { x: number; y: number }) => Math.min(...windows.map(w => (p.x - w.cx) ** 2 + (p.y - w.cy) ** 2));
      queue.sort((a, b) => distance(a) - distance(b));
      for (const [key, chunk] of chunks) {
        const [qx, qy] = key.split(',').map(Number);
        if (windows.every(w => Math.abs(qx - w.cx) > radius || Math.abs(qy - w.cy) > radius)) {
          disposeChunk(chunk);
          chunks.delete(key);
        }
      }
    }
    for (let built = 0; built < options.budget && queue.length; built++) {
      const next = queue.shift()!;
      buildChunk(next.x, next.y);
    }
    if (shadowDirty && contactShadows.shadows.visible) {
      const originX = cx * chunkSize, originY = cy * chunkSize;
      contactShadows.shadows.position.set(originX / units, 0, originY / units);
      let index = 0;
      for (const { anchors } of chunks.values()) {
        const treeCount = Math.floor(anchors.filter(anchor => anchor.tree).length * density);
        let trees = 0;
        for (const anchor of anchors) {
          if (anchor.tree && trees++ >= treeCount) continue;
          if (index >= maxShadows) break;
          contactShadows.moveShadow(index++, (anchor.x - originX) / units, (anchor.y - originY) / units,
            anchor.angle, anchor.scale * 2.4, anchor.scale * 1.5, anchor.h);
        }
      }
      contactShadows.shadows.count = index;
      contactShadows.shadows.instanceMatrix.needsUpdate = true;
      shadowDirty = false;
    }
  }

  return {
    group,
    shadowBytes: contactShadows.bytes + gravel.image.width * gravel.image.height * 4,
    update,
    get diagnostics() { return { activeChunks: chunks.size, queuedChunks: queue.length,
      meshCount: totalMeshes, bytes: totalBytes }; },
    setShadows(visible: boolean): void { contactShadows.shadows.visible = visible; },
    dispose(): void {
      contactShadows.dispose();
      for (const chunk of chunks.values()) disposeChunk(chunk);
      chunks.clear();
      gravel.dispose();
      sharedShapes.forEach(shape => shape.dispose());
      [groundMaterial, propMaterial, layeredMaterial, waterMaterial, postMaterial, railMaterial].forEach(material => material.dispose());
      group.removeFromParent();
    },
    setScenery(value: number): void {
      density = Math.max(0, Math.min(1, value));
      shadowDirty = true;
      for (const chunk of chunks.values()) for (const { mesh, count } of chunk.detail) mesh.count = Math.floor(count * density);
    },
    pointAt(camera: Camera, px: number, py: number): Vec2 | null {
      const pointer = new Vector2(px * 2 - 1, 1 - py * 2);
      const raycaster = new Raycaster(); raycaster.setFromCamera(pointer, camera);
      const surfaces = Array.from(chunks.values(), chunk => chunk.ground);
      const hit = raycaster.intersectObjects(surfaces, false)[0];
      return hit ? { x: hit.point.x * units, y: hit.point.z * units } : null;
    },
  };
}
