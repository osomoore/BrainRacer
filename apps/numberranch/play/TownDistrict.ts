import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Shape, SRGBColorSpace,
  type BufferGeometry, type Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../../../src/core/rng';
import { PASTURE_VIEW } from '../config';
import { TOWN_LAYOUT } from '../logic/townLayout';
import type { Vec2 } from '../logic/types';

const U = PASTURE_VIEW.units;
const cedar = 0x67422d;
const trim = 0xe6c897;
const iron = 0x3c4e46;

class DistrictProps {
  private readonly pieces: BufferGeometry[] = [];

  add(geometry: BufferGeometry, color: number, x: number, y: number, z: number, pitch = 0): void {
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    if (piece !== geometry) geometry.dispose();
    piece.rotateX(pitch).translate(x, y, z);
    const rgb = new Color(color);
    const colors = new Float32Array(piece.attributes.position.count * 3);
    for (let index = 0; index < colors.length; index += 3) rgb.toArray(colors, index);
    piece.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.pieces.push(piece);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, pitch = 0): void {
    this.add(new BoxGeometry(w, h, d), color, x, y, z, pitch);
  }

  barrel(x: number, z: number): void {
    this.add(new CylinderGeometry(.14, .16, .35, 9), 0xa07647, x, .175, z);
    for (const y of [.08, .25]) this.add(new CylinderGeometry(.164, .164, .04, 9), iron, x, y, z);
  }

  building(x: number, z: number, w: number, d: number, h: number,
    wall: number, roof: number, roofSeam: number, doorSide: 1 | -1): void {
    const rise = d * .29;
    this.box(x, h / 2, z, w, h, d, wall);
    const gable = new Shape().moveTo(-d / 2, 0).lineTo(d / 2, 0).lineTo(0, rise).closePath();
    const end = new ExtrudeGeometry(gable, { depth: w, bevelEnabled: false });
    end.rotateY(Math.PI / 2).translate(-w / 2, 0, 0);
    this.add(end, wall, x, h, z);
    for (const side of [-1, 1]) {
      const pitch = side * Math.atan2(rise, d / 2);
      const slope = Math.hypot(d / 2, rise) + .20;
      const middle = z + side * (d / 4 + .04);
      this.box(x, h + rise / 2, middle, w + .26, .095, slope, roof, pitch);
      for (let row = -.42; row <= .43; row += .14) {
        this.box(x + w * row, h + rise / 2 + .057, middle, .034, .024, slope, roofSeam, pitch);
      }
      this.box(x, h - .012, z + side * (d / 2 + .12), w + .30, .075, .065, trim);
    }
    this.box(x, h + rise + .03, z, w + .33, .09, .11, roofSeam);
    const front = z + doorSide * (d / 2 + .02);
    for (let plank = -.42; plank <= .43; plank += .14) this.box(x + w * plank, h / 2, front, .028, h, .038, cedar);
    this.box(x, h * .32, front, w * .30, h * .64, .075, cedar);
    this.box(x, h * .65, front + doorSide * .042, w * .34, .06, .054, trim);
    for (const offset of [-.30, .30]) {
      const at = x + w * offset;
      this.box(at, h * .58, front, w * .15, h * .27, .068, trim);
      this.box(at, h * .58, front + doorSide * .045, w * .11, h * .20, .048, iron);
      this.box(at, h * .58, front + doorSide * .073, .024, h * .20, .021, trim);
    }
  }

  finish(): Mesh {
    const mesh = new Mesh(mergeGeometries(this.pieces), new MeshLambertMaterial({ vertexColors: true }));
    this.pieces.forEach(piece => piece.dispose());
    return mesh;
  }
}

function groundSign(text: string, color: string, width: number): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e9cda0';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = '#fff2ce';
  ctx.font = 'bold 59px Georgia';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 65, 468);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sign = new Mesh(new PlaneGeometry(width, width / 4), new MeshBasicMaterial({ map }));
  sign.rotation.x = -Math.PI * .43;
  return sign;
}

function yardFloor(): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(64, 64);
  const dirt = ctx.createRadialGradient(3.5, 2.5, .5, 3.5, 2.5, 3.42);
  dirt.addColorStop(0, '#b3915bea');
  dirt.addColorStop(.61, '#b3915bdb');
  dirt.addColorStop(1, '#b3915b00');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, 0, 7, 5);
  const rng = new Rng(741);
  const grit = ['#dfbd7966', '#76583a56', '#5c492935'];
  for (let i = 0; i < 520; i++) {
    const x = rng.range(0, 7), y = rng.range(0, 5);
    if (Math.hypot((x - 3.5) * .75, y - 2.5) > 2.1) continue;
    ctx.fillStyle = grit[i % grit.length];
    ctx.fillRect(x, y, rng.range(.015, .074), rng.range(.015, .042));
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const floor = new Mesh(new PlaneGeometry(7, 5), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  return floor;
}

export class TownDistrict {
  private readonly group = new Group();

  constructor(scene: Scene, center: Vec2, ground = 0) {
    const props = new DistrictProps();
    const { corral: r, barn, saloon: shop } = TOWN_LAYOUT;
    const rx = r.x / U, rz = r.y / U;
    const w = r.width / U, d = r.depth / U, gate = 90 / U;
    const floor = yardFloor();
    floor.position.set(rx, .035, rz);
    this.group.add(floor);

    const fence = (from: number, to: number, fixed: number, alongX: boolean, intervals: number): void => {
      for (let i = 0; i <= intervals; i++) {
        const p = from + (to - from) * i / intervals;
        props.box(alongX ? p : fixed, .24, alongX ? fixed : p, .09, .48, .09, cedar);
        props.box(alongX ? p : fixed, .49, alongX ? fixed : p, .11, .037, .11, 0xa47a51);
      }
      for (const height of [.16, .34]) {
        const mid = (from + to) / 2;
        props.box(alongX ? mid : fixed, height, alongX ? fixed : mid,
          alongX ? to - from : .092, .065, alongX ? .082 : to - from, 0x946940);
      }
    };
    fence(rx - w / 2, rx + w / 2, rz - d / 2, true, 11);
    fence(rx - w / 2, rx - gate, rz + d / 2, true, 4);
    fence(rx + gate, rx + w / 2, rz + d / 2, true, 4);
    for (const x of [rx - w / 2, rx + w / 2]) fence(rz - d / 2, rz + d / 2, x, false, 7);

    props.building(barn.x / U, barn.y / U, barn.width / U, barn.depth / U, 1.18,
      0xad573d, 0x764734, 0xa97655, 1);
    const troughX = rx + 1.75, troughZ = rz - 1.53;
    props.box(troughX, .13, troughZ, 1.16, .23, .44, cedar);
    props.box(troughX, .251, troughZ, 1.01, .029, .34, 0x6e9887);
    for (const x of [rx + .57, rx + .99]) {
      props.box(x, .15, rz - 1.60, .37, .26, .44, 0xc69b50);
      props.box(x, .29, rz - 1.60, .36, .03, .39, 0xe4c06b);
    }
    for (const x of [rx - gate, rx + gate]) {
      props.box(x, .57, rz + d / 2, .13, 1.14, .13, cedar);
      props.box(x, 1.14, rz + d / 2, .19, .14, .19, 0xf0bd6a);
    }
    const corralSign = groundSign('CORRAL', '#784230', 2.25);
    corralSign.position.set(rx, .93, rz + d / 2 + .12);
    this.group.add(corralSign);

    const sx = shop.x / U, sz = shop.y / U, sw = shop.width / U, sd = shop.depth / U;
    const front = sz - sd / 2;
    props.building(sx, sz, sw, sd, 1.76, 0xb78e63, 0x4b695d, 0x768a76, -1);
    props.box(sx, .078, front - .23, sw, .15, .49, 0xa78055);
    for (let i = 0; i < 12; i++) {
      props.box(sx + (i - 5.5) * sw / 12, 1.43, front - .38, sw / 12 + .012, .067, .73,
        i % 2 ? 0xe2bb84 : 0x9e4938, -.16);
    }
    for (const x of [sx - 1.54, sx + 1.54]) {
      props.box(x, .72, front - .43, .08, 1.41, .09, cedar);
      props.barrel(x, front - .16);
    }
    const shopSign = groundSign('OUTFITTER', '#40584a', 2.59);
    shopSign.position.set(sx, 2.64, sz - .24);
    this.group.add(shopSign);

    const depotSign = groundSign('DEPOT', '#75533c', 1.28);
    depotSign.position.set(0, .79, -.91);
    this.group.add(depotSign);

    // A single solid mesh covers the buildings, fencing, and small props.
    this.group.add(props.finish());
    this.group.position.set(center.x / U, ground, center.y / U);
    scene.add(this.group);
  }

  dispose(): void {
    this.group.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      object.material.map?.dispose();
      object.material.dispose();
    });
    this.group.removeFromParent();
  }
}
