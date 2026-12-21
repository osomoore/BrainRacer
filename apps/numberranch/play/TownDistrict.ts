import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, type Scene } from 'three';
import { TOWN_LAYOUT } from '../logic/townLayout';
import type { Vec2 } from '../logic/types';

const U = 96;
const mat = (color: number) => new MeshLambertMaterial({ color });
function box(parent: Group, x: number, z: number, w: number, h: number, d: number, color: number, y = h / 2) {
  const mesh = new Mesh(new BoxGeometry(w / U, h / U, d / U), mat(color));
  mesh.position.set(x / U, y / U, z / U); parent.add(mesh); return mesh;
}
function textMark(parent: Group, x: number, z: number, color: number) {
  const plaque = new Mesh(new BoxGeometry(2.25, 0.16, 0.62), new MeshBasicMaterial({ color }));
  plaque.position.set(x / U, 1.82, z / U); parent.add(plaque);
  // Large letter-like bars remain readable as a landmark from the riding camera.
  for (let i = 0; i < 5; i++) {
    const bar = new Mesh(new BoxGeometry(0.10, 0.31, 0.08), new MeshBasicMaterial({ color: 0xfff0bd }));
    bar.position.set((x / U) + (i - 2) * 0.32, 1.84, z / U - 0.02); parent.add(bar);
  }
}
function buildHorse(parent: Group, x: number, z: number, coat: number) {
  const horse = new Group(); horse.position.set(x / U, 0, z / U); parent.add(horse);
  const body = new Mesh(new BoxGeometry(0.65, 0.38, 0.32), mat(coat)); body.position.y = 0.46; horse.add(body);
  const neck = new Mesh(new BoxGeometry(0.18, 0.42, 0.2), mat(coat)); neck.position.set(0.27, 0.68, 0); neck.rotation.z = -0.35; horse.add(neck);
  const head = new Mesh(new BoxGeometry(0.22, 0.19, 0.18), mat(coat)); head.position.set(0.35, 0.89, 0); horse.add(head);
  for (const dx of [-0.21, 0.21]) for (const dz of [-0.1, 0.1]) {
    const leg = new Mesh(new CylinderGeometry(0.035, 0.045, 0.35, 5), mat(0x49372a)); leg.position.set(dx, 0.18, dz); horse.add(leg);
  }
}

export class TownDistrict {
  private readonly group = new Group();
  private horses: Group[] = [];
  constructor(scene: Scene, private readonly center: Vec2) {
    scene.add(this.group);
    const at = (x: number, y: number) => ({ x: (center.x + x) / U, z: (center.y + y) / U });
    const street = new Mesh(new BoxGeometry(TOWN_LAYOUT.street.width / U, 0.025, TOWN_LAYOUT.street.length / U), mat(0xc49a64));
    const sp = at(0, TOWN_LAYOUT.street.y); street.position.set(sp.x, 0.016, sp.z); this.group.add(street);
    const corral = new Group(); this.group.add(corral);
    const c = at(TOWN_LAYOUT.corral.x, TOWN_LAYOUT.corral.y); corral.position.set(c.x, 0, c.z);
    const w = TOWN_LAYOUT.corral.width / U, d = TOWN_LAYOUT.corral.depth / U;
    const fenceMat = mat(0x82562f);
    for (let i = 0; i < 12; i++) {
      const x = -w / 2 + i * w / 11;
      for (const z of [-d / 2, d / 2]) { const rail = new Mesh(new BoxGeometry(0.08, 0.40, 0.08), fenceMat); rail.position.set(x, 0.20, z); corral.add(rail); }
      if (i < 11) for (const y of [0.14, 0.31]) { const rail = new Mesh(new BoxGeometry(w / 11, 0.055, 0.055), fenceMat); rail.position.set(x + w / 22, y, d / 2); corral.add(rail); }
    }
    for (const x of [-w / 2, w / 2]) for (let i = 0; i < 8; i++) {
      const z = -d / 2 + i * d / 7; const rail = new Mesh(new BoxGeometry(0.055, 0.40, 0.08), fenceMat); rail.position.set(x, 0.20, z); corral.add(rail);
    }
    box(corral, TOWN_LAYOUT.barn.x - TOWN_LAYOUT.corral.x, TOWN_LAYOUT.barn.y - TOWN_LAYOUT.corral.y, TOWN_LAYOUT.barn.width, 145, TOWN_LAYOUT.barn.depth, 0xb86f43);
    const roof = new Mesh(new ConeGeometry(1.42, 0.55, 4), mat(0x733b2e)); roof.scale.set(1, 1, 0.56); roof.position.set((TOWN_LAYOUT.barn.x-TOWN_LAYOUT.corral.x)/U, 1.02, (TOWN_LAYOUT.barn.y-TOWN_LAYOUT.corral.y)/U); roof.rotation.y=Math.PI/4; corral.add(roof);
    // Three unmistakable cowboy hats rising above the fence mark the yard.
    for (const [x, z] of [[-30,-130],[85,-130],[200,-130]]) {
      const hat = new Group(); const brim = new Mesh(new CylinderGeometry(0.32,0.32,0.06,8),mat(0x4f3323)); brim.position.y=1.25; hat.add(brim);
      const crown = new Mesh(new CylinderGeometry(0.17,0.19,0.18,8),mat(0x704a2e)); crown.position.y=1.36; hat.add(crown);
      hat.position.set(x/U,0,z/U); corral.add(hat);
    }
    textMark(corral, 0, d * U / 2 + 26, 0x5d3020);
    const outfit = new Group(); this.group.add(outfit); const o = at(TOWN_LAYOUT.outfitter.x,TOWN_LAYOUT.outfitter.y); outfit.position.set(o.x,0,o.z);
    box(outfit,0,0,380,210,250,0xb76f43);
    const awning = new Mesh(new BoxGeometry(4.2,0.28,0.7),mat(0x9c332a)); awning.position.set(0,1.45,-1.25); outfit.add(awning);
    const roof2 = new Mesh(new ConeGeometry(2.4,0.9,4),mat(0x603b31)); roof2.scale.set(1,1,0.55); roof2.position.y=2.05; roof2.rotation.y=Math.PI/4; outfit.add(roof2);
    textMark(outfit,0,-150,0x603729);
    // Street facing hitch rail.
    for (const x of [-1.1,1.1]) { const post=new Mesh(new CylinderGeometry(0.05,0.07,0.8,6),mat(0x5c3c27)); post.position.set(x,0.4,1.7); outfit.add(post); }
    const rail=new Mesh(new CylinderGeometry(0.045,0.045,2.2,6),mat(0x82562f)); rail.rotation.z=Math.PI/2; rail.position.set(0,0.58,1.7); outfit.add(rail);
  }
  setTownHorses(numbers: readonly number[]) {
    this.horses.forEach(h => h.removeFromParent()); this.horses=[];
    numbers.slice(0, 4).forEach((number,i)=>{ const x=-55+i*105,z=70; buildHorse(this.group, this.center.x + TOWN_LAYOUT.corral.x + x, this.center.y + TOWN_LAYOUT.corral.y + z, [0x9b6a43,0x53443a,0xc99760,0x704331][Math.abs(number)%4]); const h=this.group.children[this.group.children.length-1] as Group; this.horses.push(h); });
  }
  dispose() { this.group.removeFromParent(); }
}
