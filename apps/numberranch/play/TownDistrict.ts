import { BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, type BufferGeometry, type Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PASTURE_VIEW } from '../config';
import { TOWN_LAYOUT } from '../logic/townLayout';
import type { Vec2 } from '../logic/types';

const U = PASTURE_VIEW.units;
const wooden = new MeshLambertMaterial({ color: 0x82562f });
function woodBox(parent: Group, x: number, z: number, w: number, h: number, d: number, color: number) {
  const mesh = new Mesh(new BoxGeometry(w/U,h/U,d/U), new MeshLambertMaterial({color}));
  mesh.position.set(x/U,h/(2*U),z/U); parent.add(mesh); return mesh;
}
function sign(parent: Group, x: number, z: number, label: string, color: string, height = 1.75) {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = color; ctx.fillRect(0,0,768,192);
    ctx.strokeStyle = '#f2d9a2'; ctx.lineWidth = 12; ctx.strokeRect(8,8,752,176);
    ctx.fillStyle = '#fff2cd'; ctx.font = 'bold 92px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label,384,100);
  }
  const texture = new CanvasTexture(canvas); texture.colorSpace = 'srgb';
  const material = new MeshBasicMaterial({ map: texture });
  const mesh = new Mesh(new BoxGeometry(250/U,80/U,8/U), material);
  mesh.position.set(x/U, height, z/U); parent.add(mesh);
  // Printed face points toward the street (south / +z).
  const face = new Mesh(new BoxGeometry(2.45,0.72,0.025), material);
  face.position.set(x/U,height,z/U+0.045); parent.add(face);
}
function post(parent: Group, x: number, z: number, height = 0.40) {
  const mesh = new Mesh(new BoxGeometry(0.08,height,0.08), wooden);
  mesh.position.set(x, height/2, z); parent.add(mesh);
}
function batchStaticProps(root: Group) {
  root.updateMatrixWorld(true);
  const buckets = new Map<number, BufferGeometry[]>();
  const sourceGeometries = new Set<BufferGeometry>();
  const sourceMaterials = new Set<MeshLambertMaterial>();
  const staticMeshes: Mesh[] = [];
  root.traverse(object => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshLambertMaterial) || object.material.map) return;
    const color = object.material.color.getHex();
    const geometry = object.geometry.clone(); geometry.applyMatrix4(object.matrixWorld);
    const pieces = buckets.get(color) ?? []; pieces.push(geometry); buckets.set(color, pieces);
    sourceGeometries.add(object.geometry); sourceMaterials.add(object.material); staticMeshes.push(object);
  });
  for (const mesh of staticMeshes) mesh.removeFromParent();
  for (const [color, pieces] of buckets) {
    const geometry = mergeGeometries(pieces, false);
    pieces.forEach(piece => piece.dispose());
    if (!geometry) continue;
    root.add(new Mesh(geometry, new MeshLambertMaterial({ color })));
  }
  sourceGeometries.forEach(geometry => geometry.dispose());
  sourceMaterials.forEach(material => material.dispose());
}

export class TownDistrict {
  private readonly group = new Group();
  constructor(scene: Scene, center: Vec2) {
    scene.add(this.group);
    const at = (x: number,y: number) => ({x:(center.x+x)/U,z:(center.y+y)/U});
    const street = new Mesh(new BoxGeometry(TOWN_LAYOUT.street.width/U,0.025,TOWN_LAYOUT.street.length/U),new MeshLambertMaterial({color:0xc49a64}));
    const s=at(0,TOWN_LAYOUT.street.y); street.position.set(s.x,0.016,s.z); this.group.add(street);

    const r=TOWN_LAYOUT.corral, c=at(r.x,r.y), yard=new Group(); yard.position.set(c.x,0,c.z); this.group.add(yard);
    const w=r.width/U,d=r.depth/U, left=-w/2,right=w/2,top=-d/2,bottom=d/2;
    // Rails match townBarriers; the south side stays open for a broad walk-in gate.
    for (let i=0;i<=12;i++) {
      const x=left+i*w/12;
      post(yard,x,top);
      if (Math.abs(x) >= 0.98) post(yard,x,bottom);
      if(i<12) {
        const mid=x+w/24;
        for(const y of [0.14,0.31]) {
          const north=new Mesh(new BoxGeometry(w/12,0.055,0.055),wooden); north.position.set(mid,y,top); yard.add(north);
          if(mid < -0.95 || mid > 0.95) { const south=new Mesh(new BoxGeometry(w/12,0.055,0.055),wooden); south.position.set(mid,y,bottom); yard.add(south); }
        }
      }
    }
    for(const x of [left,right]) for(let i=0;i<=8;i++) {
      const z=top+i*d/8; post(yard,x,z);
      if(i<8) for(const y of [0.14,0.31]) {
        const sideRail=new Mesh(new BoxGeometry(0.055,0.055,d/8),wooden);
        sideRail.position.set(x,y,z+d/16); yard.add(sideRail);
      }
    }
    const barn=TOWN_LAYOUT.barn;
    const bx=barn.x-r.x,bz=barn.y-r.y;
    woodBox(yard,bx,bz,barn.width,145,barn.depth,0xb86f43);
    const roof=new Mesh(new ConeGeometry(1.42,0.55,4),new MeshLambertMaterial({color:0x733b2e}));
    roof.scale.set(1,1,0.56);roof.position.set(bx/U,1.82,bz/U);roof.rotation.y=Math.PI/4;yard.add(roof);
    // Oversized hat silhouettes above the fence make the Corral recognizable at a glance.
    for(const [x,z] of [[-30,-130],[85,-130],[200,-130]]) {
      const brim=new Mesh(new CylinderGeometry(0.32,0.32,0.06,8),new MeshLambertMaterial({color:0x4f3323})); brim.position.set(x/U,1.25,z/U);yard.add(brim);
      const crown=new Mesh(new CylinderGeometry(0.17,0.19,0.18,8),new MeshLambertMaterial({color:0x704a2e})); crown.position.set(x/U,1.36,z/U);yard.add(crown);
    }
    sign(yard,0,bottom+0.35,'CORRAL','#5d3020');

    const shop=TOWN_LAYOUT.saloon, o=at(shop.x,shop.y), saloon=new Group(); saloon.position.set(o.x,0,o.z);this.group.add(saloon);
    woodBox(saloon,0,0,shop.width,210,shop.depth,0xb76f43);
    const roof2=new Mesh(new ConeGeometry(2.4,0.9,4),new MeshLambertMaterial({color:0x603b31})); roof2.scale.set(1,1,0.55);roof2.position.y=2.68;roof2.rotation.y=Math.PI/4;saloon.add(roof2);
    const awning=new Mesh(new BoxGeometry(4.2,0.28,0.7),new MeshLambertMaterial({color:0x9c332a})); awning.position.set(0,1.45,-shop.depth/(2*U)-0.22);saloon.add(awning);
    sign(saloon,0,shop.depth/(2*U)+0.34,'OUTFITTER','#603729',3.2);
    // Hitch rail and awning face north toward the street entry zone.
    for(const x of [-1.1,1.1]) {const p=new Mesh(new CylinderGeometry(0.05,0.07,0.8,6),wooden);p.position.set(x,0.4,-1.7);saloon.add(p);}
    const rail=new Mesh(new CylinderGeometry(0.045,0.045,2.2,6),wooden);rail.rotation.z=Math.PI/2;rail.position.set(0,0.58,-1.7);saloon.add(rail);
    batchStaticProps(this.group);
  }
  dispose() {
    const geometries=new Set<BufferGeometry>(); const materials=new Set<MeshLambertMaterial|MeshBasicMaterial>();
    this.group.traverse(object=>{if(object instanceof Mesh){geometries.add(object.geometry);const list=Array.isArray(object.material)?object.material:[object.material];for(const material of list)if(material instanceof MeshLambertMaterial||material instanceof MeshBasicMaterial)materials.add(material);}});
    geometries.forEach(geometry=>geometry.dispose()); materials.forEach(material=>{material.map?.dispose();material.dispose();});
    this.group.removeFromParent();
  }
}
