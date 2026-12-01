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

/** One texture-sized slice of a wall: top / height in the wall's local y, and which painter fills it. */
interface WallPiece { top: number; h: number; kind: 'bottom' | 'mid' | 'top'; key: string }

/**
 * The wall is cut into slices of at most `STUNT_ART.wallPieceBlocks` unit blocks (a 100-unit wall would be one 9000 px
 * canvas, past the GPU texture limit). Plain block slices are identical, so they share one texture per wall side.
 */
export function wallPieces(L: WallLayout, groundLocalY: number, unitPx: number, key: string): WallPiece[] {
  const per = STUNT_ART.wallPieceBlocks;
  const n = wallBlocks(groundLocalY, unitPx);
  const groups = Math.max(1, Math.ceil(n / per));
  if (groups === 1) return [{ top: 0, h: L.h, kind: 'bottom', key: `${key}:b` }];
  const out: WallPiece[] = [{ top: groundLocalY - per * unitPx, h: L.h - (groundLocalY - per * unitPx), kind: 'bottom', key: `${key}:b` }];
  for (let g = 1; g < groups - 1; g++) out.push({ top: groundLocalY - (g + 1) * per * unitPx, h: per * unitPx, kind: 'mid', key: `stunt:wallmid:${L.side}` });
  out.push({ top: 0, h: groundLocalY - (groups - 1) * per * unitPx, kind: 'top', key: `${key}:t` });
  return out;
}

/** Number of unit blocks stacked above the ground line inside a wall texture. */
function wallBlocks(groundLocalY: number, unitPx: number): number {
  let n = 0;
  while (groundLocalY - (n + 1) * unitPx > 40) n++;
  return n;
}

export class WallArt {
  readonly layout: WallLayout;
  readonly images: Phaser.GameObjects.Image[] = [];
  private key: string;
  private pieces: WallPiece[];
  private lower: Phaser.GameObjects.Image[] = [];
  private upper: Phaser.GameObjects.Image[] = [];

  constructor(private scene: Phaser.Scene, id: string, private geom: PanelGeometry, maxHeight: number, readonly side: Side) {
    this.layout = wallLayout(geom, maxHeight, side);
    this.key = `stunt:wallc:${id}:${side}`;
    this.pieces = wallPieces(this.layout, geom.groundY - this.layout.y, geom.unitPx, this.key);
    this.draw();
    const L = this.layout;
    // The exit gap is the answer; the entry gap (panel 0 only) is where the car starts.
    for (const piece of this.pieces) {
      this.lower.push(scene.add.image(L.x, L.y + piece.top, piece.key).setOrigin(0, 0).setDepth(DEPTH.wall));
      this.upper.push(scene.add.image(L.x, L.y + piece.top, piece.key).setOrigin(0, 0).setDepth(DEPTH.wall));
    }
    this.images.push(...this.lower, ...this.upper);
  }

  /** Cut the opening: floor at world y `floorY`. */
  setOpeningY(floorY: number): void {
    const L = this.layout;
    const ceilY = floorY - this.geom.openingPx;
    this.pieces.forEach((piece, i) => {
      const ty = L.y + piece.top;
      const lowerTop = Math.min(piece.h, Math.max(0, floorY - ty)), upperH = Math.min(piece.h, Math.max(0, ceilY - ty));
      this.lower[i].setCrop(0, lowerTop, L.w, Math.max(0.5, piece.h - lowerTop)).setVisible(piece.h - lowerTop > 0.5);
      this.upper[i].setCrop(0, 0, L.w, Math.max(0.5, upperH)).setVisible(upperH > 0.5);
    });
  }

  /** (Re)paint the wall slices; also used after a painted PNG arrives. */
  draw(): void {
    const L = this.layout, g0 = this.geom, s = this.scene, u = g0.unitPx, t = g0.wallThick;
    const gy = g0.groundY - L.y;                      // ground line inside the wall
    const A = stuntSource(s, this.side === 'entry' ? K.wall.entryA : K.wall.exitA);
    const B = stuntSource(s, this.side === 'entry' ? K.wall.entryB : K.wall.exitB);
    const base = stuntSource(s, K.wall.base), cap = stuntSource(s, K.wall.cap);
    const n = wallBlocks(gy, u);
    for (const piece of this.pieces) {
      const tex = s.textures.exists(piece.key) ? (s.textures.get(piece.key) as Phaser.Textures.CanvasTexture) : s.textures.createCanvas(piece.key, L.w, piece.h);
      if (!tex) continue;
      const g = tex.getContext();
      g.clearRect(0, 0, L.w, piece.h);
      const y0 = piece.top;                           // world-of-wall y of this slice's top edge
      const local = (y: number): number => y - y0;
      if (piece.kind === 'bottom') {
        // below ground
        const pat = g.createPattern(base, 'repeat');
        g.fillStyle = pat ?? '#3a3358'; g.fillRect(0, local(gy), t, piece.h - local(gy));
        if (this.side === 'exit') {
          const shade = g.createLinearGradient(0, local(gy), 0, piece.h);
          shade.addColorStop(0, 'rgba(44,28,29,0)');
          shade.addColorStop(1, 'rgba(44,28,29,0.78)');
          g.fillStyle = shade;
          g.fillRect(0, local(gy), t, piece.h - local(gy));
        }
      }
      // unit blocks upward (even-numbered blocks use the first texture), then the cap above the last block
      const per = STUNT_ART.wallPieceBlocks;
      const j0 = piece.kind === 'bottom' ? 0 : Math.round((gy - (y0 + piece.h)) / u);
      const j1 = piece.kind === 'mid' || (piece.kind === 'bottom' && this.pieces.length > 1) ? j0 + per : n;
      for (let j = j0; j < j1 && j < n; j++) {
        const y = gy - (j + 1) * u;
        if (y < y0 - 1 || y + u > y0 + piece.h + 1) continue;
        g.drawImage(j % 2 ? B : A, 0, local(y), t, u);
      }
      if (piece.kind !== 'mid' && (piece.kind === 'top' || this.pieces.length === 1)) g.drawImage(cap, 0, local(gy - n * u - 40), t, 48);
      tex.refresh();
    }
  }

  destroy(): void {
    for (const im of this.images) im.destroy();
    for (const piece of this.pieces) if (piece.kind !== 'mid' && this.scene.textures.exists(piece.key)) this.scene.textures.remove(piece.key);
  }
}

/** Ensure the pieces exist (so painted upgrades are watched even before the first draw). */
export function ensureWallTextures(scene: Phaser.Scene): void {
  for (const k of [K.wall.entryA, K.wall.entryB, K.wall.exitA, K.wall.exitB, K.wall.base, K.wall.cap]) stuntTexture(scene, k);
}
