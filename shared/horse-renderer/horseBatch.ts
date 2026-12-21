import {
  Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, ShaderMaterial,
} from 'three';
import type { BakedHorse } from './horseAssets';
import type { ModelId } from './types';

const coats = [0x9e522b, 0xc7884d, 0xe6d9c1, 0x3d3335, 0x754c3f, 0xa79c99, 0x55312a, 0xdab16c].map(hex => new Color(hex));
const manes = [0x362223, 0x543326, 0xbaa28f, 0x21191b, 0x432627, 0x76665b, 0x2b2022, 0xf1d2a1].map(hex => new Color(hex));
const marking = new Color(0xf6ead9);
const markingIndex = { solid: 0, stockings: 1, blaze: 2, pinto: 3, dapple: 4 } as const;

export interface HorseCoat {
  coat: number;
  mane: number;
  markings: keyof typeof markingIndex;
  flow: number;
}

export function makeHorseBatch(asset: BakedHorse, model: ModelId, capacity: number,
  { sharePoseTexture = false } = {},
) {
  const { poses, rowCount } = asset;
  // Separate instance attributes for the preview; both batches sample the same pose atlas.
  const geometry = sharePoseTexture ? asset.geometry.clone() : asset.geometry;
  const modelBytes = sharePoseTexture
    ? asset.bytes - (poses.image.data?.byteLength ?? 0) : asset.bytes;
  const frame = new InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(DynamicDrawUsage);
  const coat = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const mane = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  const variety = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  const appearances: Array<HorseCoat | undefined> = new Array(capacity);
  const dirtyAppearanceSlots = new Set<number>();
  const customCoat = new Color();
  const customMane = new Color();
  geometry.setAttribute('poseFrame', frame);
  geometry.setAttribute('coatTint', coat);
  geometry.setAttribute('maneTint', mane);
  geometry.setAttribute('variety', variety);
  function setAppearance(index: number, appearance?: HorseCoat): void {
    const palette = (index * 5) % coats.length;
    const c = appearance ? customCoat.setHex(appearance.coat) : coats[palette];
    const m = appearance ? customMane.setHex(appearance.mane) : manes[palette];
    coat.setXYZ(index, c.r, c.g, c.b);
    mane.setXYZ(index, m.r, m.g, m.b);
    variety.setXY(index, appearance ? markingIndex[appearance.markings] : index % 4,
      appearance ? appearance.flow : ((index * 5) % 13) / 12 - 0.5);
  }
  for (let index = 0; index < capacity; index++) setAppearance(index);
  const material = new ShaderMaterial({
    uniforms: {
      poses: { value: poses },
      rowCount: { value: rowCount },
      atlasWidth: { value: poses.image.width },
      marking: { value: marking },
      referenceLook: { value: false },
      vendor: { value: model === 'kernelcad' || model === 'quaternius' },
    },
    vertexShader: /* glsl */ `
      uniform highp sampler2D poses;
      uniform int rowCount;
      uniform int atlasWidth;
      uniform vec3 marking;
      uniform bool referenceLook;
      uniform bool vendor;
      attribute vec3 color;
      attribute float dye;
      attribute float poseFrame;
      attribute vec3 coatTint;
      attribute vec3 maneTint;
      attribute vec2 variety;
      varying vec3 horseColor;

      void main() {
        int x = gl_VertexID % atlasWidth;
        int row = gl_VertexID / atlasWidth + int(poseFrame) * 2 * rowCount;
        vec3 posed = texelFetch(poses, ivec2(x, row), 0).xyz;
        vec3 normal = texelFetch(poses, ivec2(x, row + rowCount), 0).xyz;
        vec3 worldNormal = normalize(mat3(instanceMatrix) * normal);
        float sky = max(0.0, worldNormal.y);
        float sun = max(0.0, dot(worldNormal, normalize(vec3(-0.65, 0.85, 0.40))));
        float light = 0.59 + 0.24 * sky + 0.36 * sun;
        vec3 albedo = color;
        if (!(referenceLook && vendor)) {
          float shade = vendor ? 0.71 + 0.50 * max(color.r, max(color.g, color.b)) : 1.0;
          if (dye < 0.5) {
            albedo = coatTint * (vendor ? vec3(shade) : color);
            if (!vendor && position.y < 0.054) albedo *= 0.36;
            if (variety.x == 1.0 && position.y < 0.14 && position.z > -0.38) albedo = marking * 0.8;
            if (variety.x == 2.0 && position.y > 0.59 && position.z > 0.29 && abs(position.x) < 0.065)
              albedo = marking * shade;
            if (variety.x == 3.0 && position.y > 0.26 && position.y < 0.46 && position.z < -0.08 && position.z > -0.37)
              albedo = marking * 0.83;
            if (variety.x == 4.0 && position.y > 0.24 && position.y < 0.60 && position.z < 0.13) {
              float spots = sin(position.z * 38.0) * sin(position.y * 40.0 + abs(position.x) * 23.0);
              albedo = mix(albedo, marking * shade, smoothstep(0.37, 0.94, spots) * 0.54);
            }
          } else if (dye < 1.5) {
            albedo = maneTint * (vendor ? vec3(shade) : color);
            if (!referenceLook) {
              if (position.z < -0.27) posed.z += (position.z + 0.27) * variety.y * 0.45;
              if (position.z > 0.12) posed.y += (position.z - 0.12) * variety.y * 0.19;
            }
          } else if (dye < 2.5) {
            albedo = mix(coatTint, marking, variety.x == 0.0 ? 0.15 : 1.0) * shade;
          }
        }
        horseColor = albedo * light;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(posed, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 horseColor;
      void main() {
        gl_FragColor = vec4(horseColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;

  const transform = new Object3D();
  const matrix = new Matrix4();
  return {
    mesh,
    bytes: modelBytes + frame.array.byteLength + coat.array.byteLength + mane.array.byteLength
      + variety.array.byteLength + mesh.instanceMatrix.array.byteLength,
    setInstance(index: number, x: number, z: number, angle: number, width: number, height: number, length: number, pose: number, appearance?: HorseCoat) {
      transform.position.set(x, 0.01, z);
      transform.rotation.y = angle;
      transform.scale.set(width, height, length);
      matrix.compose(transform.position, transform.quaternion, transform.scale);
      mesh.setMatrixAt(index, matrix);
      frame.setX(index, pose);
      if (appearances[index] !== appearance) {
        appearances[index] = appearance;
        setAppearance(index, appearance);
        dirtyAppearanceSlots.add(index);
      }
    },
    finish(count: number, inspect: boolean) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      frame.needsUpdate = true;
      if (dirtyAppearanceSlots.size) {
        for (const attribute of [coat, mane, variety]) {
          attribute.clearUpdateRanges();
          for (const index of dirtyAppearanceSlots) attribute.addUpdateRange(index * attribute.itemSize, attribute.itemSize);
          attribute.needsUpdate = true;
        }
        dirtyAppearanceSlots.clear();
      }
      material.uniforms.referenceLook.value = inspect;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      if (!sharePoseTexture) poses.dispose();
    },
  };
}
