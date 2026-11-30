/**
 * Entry and exit walls: toy-block pieces (registered textures) composited with a code-drawn ruler (ticks every unit,
 * bold band at every ten). The exit wall is two crops of one texture around the sliding opening.
 */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry } from '../../core/types';
import { STUNT, STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntSource, stuntTexture } from '../paint/painted';

const C = STUNT_ART.col;
type Side = 'entry' | 'exit';

export interface WallLayout {
  side: Side;
  /** World x of the texture's left edge. */
  x: number;
  /** World y of the texture's top edge, and its height. */
  y: number; w: number; h: number;
  /** Wall body x range (world). */
  bodyX0: number; bodyX1: number;
  /** Face x where the car meets the wall, and where ruler labels attach (outer side). */
  faceX: number; labelX: number;
}

export function wallLayout(geom: PanelGeometry, maxHeight: number, side: Side): WallLayout {
  const A = STUNT_ART, t = geom.wallThick, nub = A.nubLen;
  const topUnits = maxHeight + STUNT.openingUnits + A.wallTopPadUnits;
  const y = geom.groundY - topUnits * geom.unitPx - 44;
  const h = geom.groundY + A.groundDepth - y;
  if (side === 'entry') {
    // Entry wall body sits right of entryWallX (logic/geometry.ts): [entryWallX, entryWallX + wallThick].
    const bodyX0 = geom.entryWallX, bodyX1 = bodyX0 + t;
    return { side, x: bodyX0 - nub, y, w: t + nub, h, bodyX0, bodyX1, faceX: bodyX1, labelX: bodyX0 - nub - 10 };
  }
  const bodyX0 = geom.exitWallX, bodyX1 = bodyX0 + t;
  return { side, x: bodyX0, y, w: t + nub, h, bodyX0, bodyX1, faceX: bodyX0, labelX: bodyX1 + nub + 10 };
}

export class WallArt {
  readonly layout: WallLayout;
  readonly images: Phaser.GameObjects.Image[] = [];
  private key: string;
  private lower?: Phaser.GameObjects.Image;
  private upper?: Phaser.GameObjects.Image;
  private whole?: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene, id: string, private geom: PanelGeometry, private maxHeight: number, readonly side: Side) {
    this.layout = wallLayout(geom, maxHeight, side);
    this.key = `stunt:wallc:${id}:${side}`;
    this.draw();
    const L = this.layout;
    // Both walls have a gap: the exit's is the answer, the entry's is where the car came in (start height).
    this.lower = scene.add.image(L.x, L.y, this.key).setOrigin(0, 0).setDepth(DEPTH.wall);
    this.upper = scene.add.image(L.x, L.y, this.key).setOrigin(0, 0).setDepth(DEPTH.wall);
    for (const im of [this.whole, this.lower, this.upper]) if (im) this.images.push(im);
  }

  /** Cut the opening: floor at world y `floorY`. */
  setOpeningY(floorY: number): void {
    const L = this.layout;
    const ceilY = floorY - this.geom.openingPx;
    const lowerTop = floorY - L.y, upperH = ceilY - L.y;
    this.lower?.setCrop(0, lowerTop, L.w, Math.max(0.5, L.h - lowerTop));
    this.upper?.setCrop(0, 0, L.w, Math.max(0.5, upperH));
    this.upper?.setVisible(upperH > 0.5);
  }

  /** (Re)paint the composite wall texture; also used after a painted PNG arrives. */
  draw(): void {
    const L = this.layout, g0 = this.geom, s = this.scene, u = g0.unitPx, t = g0.wallThick, nub = STUNT_ART.nubLen;
    let tex = s.textures.exists(this.key) ? (s.textures.get(this.key) as Phaser.Textures.CanvasTexture) : s.textures.createCanvas(this.key, L.w, L.h);
    if (!tex) return;
    const g = tex.getContext();
    g.clearRect(0, 0, L.w, L.h);
    const bx = this.side === 'entry' ? nub : 0;      // body left edge inside the texture
    const gy = g0.groundY - L.y;                      // ground line inside the texture
    const a = stuntSource(s, this.side === 'entry' ? K.wall.entryA : K.wall.exitA);
    const b = stuntSource(s, this.side === 'entry' ? K.wall.entryB : K.wall.exitB);
    const base = stuntSource(s, K.wall.base), cap = stuntSource(s, K.wall.cap);
    // below ground
    const pat = g.createPattern(base, 'repeat');
    g.fillStyle = pat ?? '#3a3358'; g.fillRect(bx, gy, t, L.h - gy);
    // unit blocks upward, then the cap
    const nBlocks = Math.floor(gy / u) - 0;
    let topY = gy;
    for (let j = 0; j < nBlocks && gy - (j + 1) * u > 40; j++) { g.drawImage(j % 2 ? b : a, bx, gy - (j + 1) * u, t, u); topY = gy - (j + 1) * u; }
    g.drawImage(cap, bx, topY - 40, t, 48);
    // ruler: tick every unit, bold gold band at every ten
    const nubX = this.side === 'entry' ? 0 : bx + t;
    for (let k = 0; k <= this.maxHeight; k++) {
      const y = gy - k * u, ten = k > 0 && k % 10 === 0;
      g.fillStyle = C.ink; g.fillRect(nubX, y - 6, nub, 12);
      g.fillStyle = ten ? C.tickTen : C.tick; g.fillRect(nubX + 2, y - 3.5, nub - 4, 7);
      g.fillStyle = C.ink; g.fillRect(bx, y - (ten ? 11 : 5), t, ten ? 22 : 10);
      g.fillStyle = ten ? C.tickTen : C.tick; g.fillRect(bx + 3, y - (ten ? 8 : 2.5), t - 6, ten ? 16 : 5);
    }
    tex.refresh();
  }

  destroy(): void {
    for (const im of this.images) im.destroy();
    if (this.scene.textures.exists(this.key)) this.scene.textures.remove(this.key);
  }
}

/** Ensure the pieces exist (so painted upgrades are watched even before the first draw). */
export function ensureWallTextures(scene: Phaser.Scene): void {
  for (const k of [K.wall.entryA, K.wall.entryB, K.wall.exitA, K.wall.exitB, K.wall.base, K.wall.cap]) stuntTexture(scene, k);
}
