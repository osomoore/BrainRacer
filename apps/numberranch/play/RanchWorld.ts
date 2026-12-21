import {
  BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, TorusGeometry,
  Vector3, type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryBytes } from '../../../shared/horse-renderer/horseAssets';
import { addPasture } from '../../../shared/horse-renderer/pasture';
import { DEXTERITY_JUMP, PASTURE_VIEW as VIEW, RIDE, TOWN } from '../config';
import type { Horse } from '../logic/horse';
import type { RanchRider } from '../logic/ranch';
import type { RiderState } from '../logic/rider';
import type { Circle, Vec2 } from '../logic/types';
import type { WorldLayout } from '../logic/worldGen';
import { TownDistrict } from './TownDistrict';

const units = VIEW.units;
const riderSize = RIDE.radius * 2 / units;
const hoopRadius = 0.19;
type RiderTack = { saddle?: number; lasso?: number; blanket?: number; hat?: number };

function paint(geometry: BufferGeometry, hex: number): BufferGeometry {
  const color = new Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function cliffGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1, 4, 4, 1);
  const vertices = geometry.attributes.position;
  const colors = new Float32Array(vertices.count * 3);
  const strata = [0xb9a699, 0xece0d3, 0xd3b9a5, 0xf3dcc2, 0xffecd1].map(hex => new Color(hex));
  for (let i = 0; i < vertices.count; i++) {
    const alongWall = vertices.getX(i);
    const elevation = vertices.getY(i) + 0.5;
    const shoulder = Math.sin((alongWall + 0.5) * Math.PI);
    const crest = 0.09 * Math.sin(alongWall * 10) + 0.06 * Math.cos(alongWall * 19);
    vertices.setY(i, elevation - 0.5 + elevation * shoulder * crest);
    vertices.setZ(i, vertices.getZ(i) * (1 - elevation * 0.30 + shoulder * 0.14));
    strata[Math.round(elevation * 4)].toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addRanchWorld(scene: Scene, world: WorldLayout, town: Vec2, riders: number, capacity: number) {
  const circle = ({ x, y, radius }: Circle) => ({ x: x / units, z: y / units, radius: radius / units });
  const { grassland, canyon } = world;
  const pasture = addPasture(scene, {
    groundWidth: (world.width + VIEW.groundMargin * 2) / units,
    groundDepth: (world.height + VIEW.groundMargin * 2) / units,
    centerX: world.width / 2 / units,
    centerZ: world.height / 2 / units,
    shadowCapacity: capacity,
    rocks: world.rocks.map(circle),
    cacti: world.cacti.map(circle),
    dryTerrain: grassland ? (x, z) => {
      const gx = x * units, gy = z * units;
      const distance = Math.hypot(gx - grassland.x, gy - grassland.y);
      const terrainRipple = Math.sin(x * 0.22 + z * 0.19) * 115 + Math.sin(z * 0.43) * 65;
      const edge = MathUtils.smoothstep(distance + terrainRipple, grassland.radius * 0.69, grassland.radius * 1.17);
      if (!canyon) return edge;
      const lateral = 1 - MathUtils.smoothstep(Math.abs(gx - canyon.centerX), canyon.halfWidth, canyon.halfWidth + 360);
      const lengthwise = 1 - MathUtils.smoothstep(Math.abs(gy - canyon.centerY), canyon.halfLength, canyon.halfLength + 310);
      return Math.max(edge, lateral * lengthwise * 0.83);
    } : undefined,
  });

  const group = new Group();
  scene.add(group);
  const townDistrict = new TownDistrict(scene, town);
  const transform = new Object3D();
  const border = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial({ color: 0xa58352 }), 4);
  const width = world.width / units;
  const depth = world.height / units;
  const edges = [
    [width / 2, 0, width, 0.08], [width / 2, depth, width, 0.08],
    [0, depth / 2, 0.08, depth], [width, depth / 2, 0.08, depth],
  ];
  edges.forEach(([x, z, w, d], index) => {
    transform.position.set(x, 0.07, z);
    transform.scale.set(w, 0.14, d);
    transform.updateMatrix();
    border.setMatrixAt(index, transform.matrix);
  });
  group.add(border);
  const canyonStart = world.canyonCliffStartIndex ?? world.cliffs.length;
  const cliff = new InstancedMesh(cliffGeometry(), new MeshLambertMaterial({ vertexColors: true }),
    Math.max(1, world.cliffs.length));
  const sandstone = [0xae6d48, 0xc48555, 0xb9794d].map(hex => new Color(hex));
  const looseRock = new Color(0x99764e);
  world.cliffs.forEach(({ ax, ay, bx, by }, index) => {
    const canyonWall = index >= canyonStart;
    const tier = index % sandstone.length;
    const height = canyonWall ? 1.14 + tier * 0.21 : 0.52;
    const thickness = canyonWall ? 0.60 + tier * 0.09 : 0.22;
    transform.position.set((ax + bx) / (2 * units), height / 2, (ay + by) / (2 * units));
    transform.rotation.y = -Math.atan2(by - ay, bx - ax);
    transform.scale.set(Math.hypot(bx - ax, by - ay) / units, height, thickness);
    transform.updateMatrix();
    cliff.setMatrixAt(index, transform.matrix);
    cliff.setColorAt(index, canyonWall ? sandstone[tier] : looseRock);
  });
  cliff.count = world.cliffs.length;
  group.add(cliff);

  const plaza = new Mesh(new CircleGeometry(TOWN.radius / units, 32).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xe1bc7e }));
  plaza.position.set(town.x / units, 0.004, town.y / units);
  group.add(plaza);
  const depot = new Group();
  depot.position.copy(plaza.position);
  const walls = new Mesh(new BoxGeometry(0.88, 0.48, 0.67), new MeshLambertMaterial({ color: 0xc28c59 }));
  walls.position.y = 0.24;
  const roof = new Mesh(new ConeGeometry(0.75, 0.33, 4), new MeshLambertMaterial({ color: 0x804637 }));
  roof.position.y = 0.64;
  roof.rotation.y = Math.PI / 4;
  depot.add(walls, roof);
  group.add(depot);

  const actorMaterial = new MeshLambertMaterial({ vertexColors: true });
  const ropeGeometry = new CylinderGeometry(0.02, 0.02, 1, 5);
  const hoopGeometry = new TorusGeometry(hoopRadius, 0.021, 5, 16);
  const targetGeometry = new TorusGeometry(1, 0.026, 4, 24).rotateX(-Math.PI / 2);
  const hatParts = [
    new CylinderGeometry(0.19, 0.19, 0.04, 8).translate(0, 0.31, 0),
    new CylinderGeometry(0.10, 0.13, 0.12, 8).translate(0, 0.37, 0),
  ];
  const hatGeometry = mergeGeometries(hatParts);
  hatParts.forEach(part => part.dispose());
  const saddleGeometry = new BoxGeometry(0.37, 0.10, 0.48).translate(0, -0.035, -0.04);
  const blanketParts = [
    paint(new BoxGeometry(0.60, 0.055, 0.58).translate(0, -0.095, -0.055), 0xffffff),
    paint(new BoxGeometry(0.64, 0.054, 0.075).translate(0, -0.085, 0.12), 0xaeaeae),
    paint(new BoxGeometry(0.64, 0.054, 0.075).translate(0, -0.085, -0.23), 0xaeaeae),
  ];
  const blanketGeometry = mergeGeometries(blanketParts);
  blanketParts.forEach(part => part.dispose());
  const riderViews = Array.from({ length: riders }, (_, i) => {
    const parts = [
      paint(new CylinderGeometry(0.13, 0.17, 0.31, 6), VIEW.riderColors[i]),
      paint(new BoxGeometry(0.17, 0.16, 0.17).translate(0, 0.21, 0), 0xe7ad7e),
    ];
    const actor = new Mesh(mergeGeometries(parts), actorMaterial);
    parts.forEach(part => part.dispose());
    const hat = new Mesh(hatGeometry, new MeshLambertMaterial({ color: 0x68432f }));
    const saddle = new Mesh(saddleGeometry, new MeshLambertMaterial());
    const blanket = new Mesh(blanketGeometry, new MeshLambertMaterial({ vertexColors: true }));
    actor.add(blanket, saddle, hat);
    const ropeMaterial = new MeshBasicMaterial({ color: 0xfce5ae });
    const rope = new Mesh(ropeGeometry, ropeMaterial);
    const hoop = new Mesh(hoopGeometry, ropeMaterial);
    const target = new Mesh(targetGeometry, new MeshBasicMaterial({ color: VIEW.riderColors[i] }));
    // Use distinct radii when both riders select the same horse.
    target.layers.set(i + 1);
    group.add(actor, rope, hoop, target);
    return { actor, rope, hoop, target, hat, saddle, blanket };
  });
  const grip = new Vector3();
  const end = new Vector3();
  const direction = new Vector3();
  const up = new Vector3(0, 1, 0);
  const geometries = new Set<Mesh['geometry']>();
  const materials = new Set<MeshLambertMaterial | MeshBasicMaterial>();
  const instances: InstancedMesh[] = [];
  group.traverse(object => {
    if (object instanceof InstancedMesh) instances.push(object);
    if (object instanceof Mesh) {
      geometries.add(object.geometry);
      materials.add(object.material);
    }
  });
  const bytes = pasture.bytes
    + Array.from(geometries).reduce((sum, geometry) => sum + geometryBytes(geometry), 0)
    + instances.reduce((sum, mesh) => sum + mesh.instanceMatrix.array.byteLength
      + (mesh.instanceColor?.array.byteLength ?? 0), 0);

  return {
    pasture,
    bytes,
    setTownHorses(numbers: readonly number[]) { townDistrict.setTownHorses(numbers); },
    setRiderTack(index: number, tack: RiderTack) {
      const { hat, saddle, blanket, rope } = riderViews[index];
      hat.material.color.setHex(tack.hat ?? 0x68432f);
      saddle.visible = tack.saddle !== undefined;
      if (tack.saddle !== undefined) saddle.material.color.setHex(tack.saddle);
      blanket.visible = tack.blanket !== undefined;
      if (tack.blanket !== undefined) blanket.material.color.setHex(tack.blanket);
      rope.material.color.setHex(tack.lasso ?? 0xfce5ae);
    },
    syncRider(index: number, rider: RiderState, selected: Horse | undefined,
      roped: boolean, horseHeight: number, mountHeight: number, lariatAngle: number, bob: number,
      throwing: RanchRider['throwing'], loopRadius: number, jumpTime = 0, jumpDuration: number = DEXTERITY_JUMP.flightSec) {
      const { actor, rope, hoop, target } = riderViews[index];
      const jumpLift = jumpTime > 0 ? Math.sin((1 - jumpTime / jumpDuration) * Math.PI) * 0.9 : 0;
      actor.position.set(rider.x / units, riderSize * (horseHeight * mountHeight * 0.62 + bob + jumpLift), rider.y / units);
      actor.rotation.y = Math.PI / 2 - rider.angle;
      actor.scale.setScalar(riderSize);

      target.visible = !!selected;
      if (selected) {
        target.position.set(selected.x / units, 0.026, selected.y / units);
        target.scale.setScalar(selected.radius * (1.28 + index * 0.12) / units);
      }
      grip.copy(actor.position);
      grip.y += 0.21;
      hoop.visible = !roped;
      if (roped && selected) {
        end.set(selected.x / units, horseHeight * selected.radius * 1.6 / units, selected.y / units);
      } else {
        const spin = lariatAngle + index * Math.PI;
        if (throwing) {
          const { tipX, tipY, progress } = throwing;
          const arc = Math.sin(progress * Math.PI) * 0.55;
          hoop.position.set(tipX / units, grip.y + 0.30 + arc, tipY / units);
        } else {
          hoop.position.set(grip.x + Math.cos(spin) * RIDE.lariatRadius / units,
            grip.y + 0.30, grip.z + Math.sin(spin) * RIDE.lariatRadius / units);
        }
        // An elliptical loop makes its rotation readable from above and along a shallow camera angle.
        const scale = (throwing?.rope.loopRadius ?? loopRadius) / (units * hoopRadius);
        hoop.scale.set(scale, scale * 0.78, Math.max(0.6, scale));
        hoop.rotation.set(Math.PI / 2 + 0.46 * Math.sin(spin), 0.18 * Math.cos(spin), spin);
        end.copy(hoop.position);
      }
      direction.subVectors(end, grip);
      const length = direction.length();
      rope.visible = length > 0.001;
      if (rope.visible) {
        rope.position.copy(grip).lerp(end, 0.5);
        rope.quaternion.setFromUnitVectors(up, direction.divideScalar(length));
        rope.scale.y = length;
      }
    },
    dispose() {
      instances.forEach(mesh => mesh.dispose());
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
      group.removeFromParent();
      townDistrict.dispose();
      pasture.dispose();
    },
  };
}
