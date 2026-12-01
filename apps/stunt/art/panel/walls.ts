/**
 * Gate walls: toy-block pieces (registered textures), no ruler. The wall is two crops of one texture around the sliding
 * opening. Gates are shared (panel i's exit wall is panel i+1's entry wall): the panel view draws the entry wall only on
 * panel 0 and every panel draws its own exit wall.
 */
import type Phaser from 'phaser';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry } from '../../core/types';
import { STUNT, STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntSource, stuntTexture } from '../paint/painted';

type Side = 'entry' | 'exit';

export interface WallLayout {
  side: Side;
  /** World x of the texture's left edge. */
  x: number;
  /** World y of the texture's top edge, and its height. */
  y: number; w: number; h: number;
  /** Wall body x range (world). */
  bodyX0: number; bodyX1: number;
  /** Face x where the car meets the wall. */
  faceX: number;
}

export function wallLayout(geom: PanelGeometry, maxHeight: number, side: Side): WallLayout {
  const A = STUNT_ART, t = geom.wallThick;
  const topUnits = maxHeight + STUNT.openingUnits + A.wallTopPadUnits;
  const y = geom.groundY - topUnits * geom.unitPx - 44;
  // The centre pillar reaches the valley floor. The start wall sits on solid ground.
  const bottomY = geom.groundY + (side === 'exit' ? A.gateChasmDepth : A.groundDepth);
  const h = bottomY - y;
  if (side === 'entry') {
    // Entry wall body sits right of entryWallX (logic/geometry.ts): [entryWallX, entryWallX + wallThick].
    const bodyX0 = geom.entryWallX, bodyX1 = bodyX0 + t;
    return { side, x: bodyX0, y, w: t, h, bodyX0, bodyX1, faceX: bodyX1 };
  }
  const bodyX0 = geom.exitWallX, bodyX1 = bodyX0 + t;
  return { side, x: bodyX0, y, w: t, h, bodyX0, bodyX1, faceX: bodyX0 };
}

export class WallArt {
  readonly layout: WallLayout;
  readonly images: Phaser.GameObjects.Image[] = [];
  private key: string;
  private lower?: Phaser.GameObjects.Image;
  private upper?: Phaser.GameObjects.Image;
  private whole?: Phaser.GameObjects.Image;

  constructor(private scene: Phaser.Scene, id: string, private geom: PanelGeometry, maxHeight: number, readonly side: Side) {
    this.layout = wallLayout(geom, maxHeight, side);
    this.key = `stunt:wallc:${id}:${side}`;
    this.draw();
    const L = this.layout;
    // The exit gap is the answer; the entry gap (panel 0 only) is where the car starts.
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
    const L = this.layout, g0 = this.geom, s = this.scene, u = g0.unitPx, t = g0.wallThick;
    let tex = s.textures.exists(this.key) ? (s.textures.get(this.key) as Phaser.Textures.CanvasTexture) : s.textures.createCanvas(this.key, L.w, L.h);
    if (!tex) return;
    const g = tex.getContext();
    g.clearRect(0, 0, L.w, L.h);
    const bx = 0;                                     // body left edge inside the texture
    const gy = g0.groundY - L.y;                      // ground line inside the texture
    const a = stuntSource(s, this.side === 'entry' ? K.wall.entryA : K.wall.exitA);
    const b = stuntSource(s, this.side === 'entry' ? K.wall.entryB : K.wall.exitB);
    const base = stuntSource(s, K.wall.base), cap = stuntSource(s, K.wall.cap);
    // below ground
    const pat = g.createPattern(base, 'repeat');
    g.fillStyle = pat ?? '#3a3358'; g.fillRect(bx, gy, t, L.h - gy);
    if (this.side === 'exit') {
      const shade = g.createLinearGradient(0, gy, 0, L.h);
      shade.addColorStop(0, 'rgba(44,28,29,0)');
      shade.addColorStop(1, 'rgba(44,28,29,0.78)');
      g.fillStyle = shade;
      g.fillRect(bx, gy, t, L.h - gy);
    }
    // unit blocks upward, then the cap
    const nBlocks = Math.floor(gy / u) - 0;
    let topY = gy;
    for (let j = 0; j < nBlocks && gy - (j + 1) * u > 40; j++) { g.drawImage(j % 2 ? b : a, bx, gy - (j + 1) * u, t, u); topY = gy - (j + 1) * u; }
    g.drawImage(cap, bx, topY - 40, t, 48);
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
