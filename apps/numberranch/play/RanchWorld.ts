import {
  BoxGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, TorusGeometry,
  Vector3, type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryBytes } from '../../../shared/horse-renderer/horseAssets';
import { addPasture } from '../../../shared/horse-renderer/pasture';
import { PASTURE_VIEW as VIEW, RIDE, TOWN } from '../config';
import type { Horse } from '../logic/horse';
import type { RiderState } from '../logic/rider';
import type { Circle, Vec2 } from '../logic/types';
import type { WorldLayout } from '../logic/worldGen';

const units = VIEW.units;
const riderSize = RIDE.radius * 2 / units;

function paint(geometry: BufferGeometry, hex: number): BufferGeometry {
  const color = new Color(hex);
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

export function addRanchWorld(scene: Scene, world: WorldLayout, town: Vec2, riders: number, capacity: number) {
  const circle = ({ x, y, radius }: Circle) => ({ x: x / units, z: y / units, radius: radius / units });
  const pasture = addPasture(scene, {
    groundWidth: (world.width + VIEW.groundMargin * 2) / units,
    groundDepth: (world.height + VIEW.groundMargin * 2) / units,
    centerX: world.width / 2 / units,
    centerZ: world.height / 2 / units,
    shadowCapacity: capacity,
    rocks: world.rocks.map(circle),
    cacti: world.cacti.map(circle),
  });

  const group = new Group();
  scene.add(group);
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
  const cliff = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial({ color: 0x99764e }), world.cliffs.length);
  world.cliffs.forEach(({ ax, ay, bx, by }, index) => {
    transform.position.set((ax + bx) / (2 * units), 0.26, (ay + by) / (2 * units));
    transform.rotation.y = -Math.atan2(by - ay, bx - ax);
    transform.scale.set(Math.hypot(bx - ax, by - ay) / units, 0.52, 0.22);
    transform.updateMatrix();
    cliff.setMatrixAt(index, transform.matrix);
  });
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

  const ropeMaterial = new MeshBasicMaterial({ color: 0xfce5ae });
  const actorMaterial = new MeshLambertMaterial({ vertexColors: true });
  const ropeGeometry = new CylinderGeometry(0.02, 0.02, 1, 5);
  const hoopGeometry = new TorusGeometry(0.19, 0.021, 5, 16);
  const targetGeometry = new TorusGeometry(1, 0.026, 4, 24).rotateX(-Math.PI / 2);
  const riderViews = Array.from({ length: riders }, (_, i) => {
    const parts = [
      paint(new CylinderGeometry(0.13, 0.17, 0.31, 6), VIEW.riderColors[i]),
      paint(new BoxGeometry(0.17, 0.16, 0.17).translate(0, 0.21, 0), 0xe7ad7e),
      paint(new CylinderGeometry(0.19, 0.19, 0.04, 8).translate(0, 0.31, 0), 0x68432f),
      paint(new CylinderGeometry(0.10, 0.13, 0.12, 8).translate(0, 0.37, 0), 0x68432f),
    ];
    const actor = new Mesh(mergeGeometries(parts), actorMaterial);
    parts.forEach(part => part.dispose());
    const rope = new Mesh(ropeGeometry, ropeMaterial);
    const hoop = new Mesh(hoopGeometry, ropeMaterial);
    const target = new Mesh(targetGeometry, new MeshBasicMaterial({ color: VIEW.riderColors[i] }));
    // Only the rider that selected a horse sees its highlight.
    target.layers.set(i + 1);
    group.add(actor, rope, hoop, target);
    return { actor, rope, hoop, target };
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
    + instances.reduce((sum, mesh) => sum + mesh.instanceMatrix.array.byteLength, 0);

  return {
    pasture,
    bytes,
    syncRider(index: number, rider: RiderState, selected: Horse | undefined,
      roped: boolean, horseHeight: number, lariatAngle: number, bob: number) {
      const { actor, rope, hoop, target } = riderViews[index];
      actor.position.set(rider.x / units, riderSize * (horseHeight * 0.62 + bob), rider.y / units);
      actor.rotation.y = Math.PI / 2 - rider.angle;
      actor.scale.setScalar(riderSize);

      target.visible = !!selected;
      if (selected) {
        target.position.set(selected.x / units, 0.026, selected.y / units);
        target.scale.setScalar(selected.radius * 1.28 / units);
      }
      grip.copy(actor.position);
      grip.y += 0.21;
      hoop.visible = !roped;
      if (roped && selected) {
        end.set(selected.x / units, horseHeight * selected.radius * 1.6 / units, selected.y / units);
      } else {
        hoop.position.set(grip.x + Math.cos(lariatAngle) * RIDE.lariatRadius / units,
          grip.y + 0.30, grip.z + Math.sin(lariatAngle) * RIDE.lariatRadius / units);
        hoop.rotation.set(Math.PI / 2 + 0.24 * Math.sin(lariatAngle), 0, lariatAngle);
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
      pasture.dispose();
    },
  };
}
