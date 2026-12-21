import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, TorusGeometry,
  Vector3, type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { geometryBytes } from '../../../shared/horse-renderer/horseAssets';
import { addPastureShadows } from '../../../shared/horse-renderer/pasture';
import { DEXTERITY_JUMP, PASTURE_VIEW as VIEW, RIDE, TOWN } from '../config';
import type { Horse } from '../logic/horse';
import type { RanchRider } from '../logic/ranch';
import type { RiderState } from '../logic/rider';
import type { TerrainTown } from '../logic/proceduralTerrain';
import type { ExpandedTerrain } from '../logic/expandedTerrain';
import { addProceduralLandscape } from './ProceduralLandscape';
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

export function addRanchWorld(scene: Scene, world: ExpandedTerrain, riders: number, capacity: number) {
  const pasture = addPastureShadows(scene, capacity);
  const landscape = addProceduralLandscape(scene, world);
  const group = new Group();
  scene.add(group);
  const groundAt = (x: number, y: number) => world.heightAt(x, y) / units;

  const plazaGeometry = new RingGeometry(TOWN.radius / units - .075, TOWN.radius / units, 48).rotateX(-Math.PI / 2);
  const plazaMaterial = new MeshBasicMaterial({ color: 0xeed7a2, transparent: true, opacity: .8 });
  const depotWalls = new BoxGeometry(0.88, 0.48, 0.67);
  const depotRoof = new ConeGeometry(0.75, 0.33, 4);
  const wallPaint = new MeshLambertMaterial({ color: 0xc28c59 });
  const roofPaint = new MeshLambertMaterial({ color: 0x804637 });
  const districts = new Map<TerrainTown['id'], { district: TownDistrict; markers: Group }>();
  function syncTowns(towns: readonly TerrainTown[]): void {
    for (const [id, { district, markers }] of districts) {
      if (towns.some(town => town.id === id)) continue;
      district.dispose();
      markers.removeFromParent();
      districts.delete(id);
    }
    for (const town of towns) {
      if (districts.has(town.id)) continue;
      const district = new TownDistrict(scene, town, groundAt(town.x, town.y));
      const markers = new Group();
      const plaza = new Mesh(plazaGeometry, plazaMaterial);
      plaza.position.set(town.x / units, groundAt(town.x, town.y) + 0.015, town.y / units);
      const depot = new Group();
      depot.position.copy(plaza.position);
      depot.position.z -= TOWN.radius / units * 0.62;
      const walls = new Mesh(depotWalls, wallPaint);
      walls.position.y = 0.24;
      const roof = new Mesh(depotRoof, roofPaint);
      roof.position.y = 0.64;
      roof.rotation.y = Math.PI / 4;
      depot.add(walls, roof);
      markers.add(plaza, depot);
      group.add(markers);
      districts.set(town.id, { district, markers });
    }
  }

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
  const bytes = pasture.bytes + landscape.shadowBytes
    + Array.from(geometries).reduce((sum, geometry) => sum + geometryBytes(geometry), 0)
    + instances.reduce((sum, mesh) => sum + mesh.instanceMatrix.array.byteLength
      + (mesh.instanceColor?.array.byteLength ?? 0), 0);

  return {
    pasture,
    landscape,
    get bytes() { return bytes + landscape.diagnostics.bytes; },
    syncTowns,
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
      throwing: RanchRider['throwing'], loopRadius: number, jumpTime = 0, jumpDuration: number = DEXTERITY_JUMP.flightSec, swimSink = 0) {
      const { actor, rope, hoop, target } = riderViews[index];
      const jumpLift = jumpTime > 0 ? Math.sin((1 - jumpTime / jumpDuration) * Math.PI) * 0.9 : 0;
      actor.position.set(rider.x / units, groundAt(rider.x, rider.y) - swimSink + riderSize * (horseHeight * mountHeight * 0.62 + bob + jumpLift), rider.y / units);
      actor.rotation.y = Math.PI / 2 - rider.angle;
      actor.scale.setScalar(riderSize);

      target.visible = !!selected;
      if (selected) {
        target.position.set(selected.x / units, groundAt(selected.x, selected.y) + 0.041, selected.y / units);
        target.scale.setScalar(selected.radius * (1.28 + index * 0.12) / units);
      }
      grip.copy(actor.position);
      grip.y += 0.21;
      hoop.visible = !roped;
      if (roped && selected) {
        end.set(selected.x / units, groundAt(selected.x, selected.y) + horseHeight * selected.radius * 1.6 / units, selected.y / units);
      } else {
        const spin = lariatAngle + index * Math.PI;
        if (throwing) {
          const { tipX, tipY, progress } = throwing;
          const arc = Math.sin(progress * Math.PI) * 0.55;
          hoop.position.set(tipX / units, groundAt(tipX, tipY) + grip.y - groundAt(rider.x, rider.y) + 0.30 + arc, tipY / units);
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
      syncTowns([]);
      [plazaGeometry, depotWalls, depotRoof].forEach(geometry => geometry.dispose());
      [plazaMaterial, wallPaint, roofPaint].forEach(material => material.dispose());
      landscape.dispose();
      pasture.dispose();
    },
  };
}
