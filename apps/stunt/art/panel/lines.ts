/**
 * Faint height lines: one per integer height across the panel. A baked tile (one period of the strong-line pattern,
 * shared by every panel) is repeated with a tile sprite, so a 100-unit panel never needs one tall canvas.
 */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry } from '../../core/types';
import { heightLines } from './labels';

const TILE_KEY = 'stunt-hlines-tile';

/** The tile: `every` lines, the strong one (height divisible by `every`) last; rows run from the top downwards. */
function ensureTile(scene: Phaser.Scene, unitPx: number): string {
  const A = STUNT_ART.heightLines, key = `${TILE_KEY}:${unitPx}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 8, A.every * unitPx);
  if (!tex) return key;
  const g = tex.getContext();
  for (let i = 0; i < A.every; i++) {
    const strong = i === A.every - 1, y = i * unitPx + unitPx / 2, t = strong ? A.pxStrong : A.px;
    g.fillStyle = `rgba(20,33,61,${A.shade * (strong ? 1.6 : 1)})`; g.fillRect(0, y - t / 2 + 1.5, 8, t);
    g.fillStyle = `rgba(255,255,255,${strong ? A.alphaStrong : A.alpha})`; g.fillRect(0, y - t / 2 - 0.5, 8, t);
  }
  tex.refresh();
  return key;
}

export class HeightLinesArt {
  private imgs: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene, _id: string, geom: PanelGeometry, minHeight: number) {
    const A = STUNT_ART.heightLines, u = geom.unitPx, every = A.every;
    const lines = heightLines(minHeight, geom.maxHeight, every);
    if (!lines.length) return;
    const hi = lines[lines.length - 1].h, lo = lines[0].h;
    const x0 = geom.entryWallX, w = geom.exitWallX + geom.wallThick - x0;
    const key = ensureTile(scene, u);
    // One image per period of the pattern (a tile sprite would allocate a canvas as big as the whole panel).
    for (let k = Math.floor(lo / every); k <= Math.floor(hi / every); k++) {
      const top = Math.min(hi, k * every + every - 1), bottom = Math.max(lo, k * every);
      const im = scene.add.image(x0, geom.groundY - (k * every + every - 1) * u - u / 2, key).setOrigin(0, 0)
        .setDisplaySize(w, every * u).setDepth(DEPTH.backdrop + 3);
      if (top - bottom + 1 < every) im.setCrop(0, (k * every + every - 1 - top) * u, 8, (top - bottom + 1) * u);
      this.imgs.push(im);
    }
  }

  destroy(): void {
    for (const im of this.imgs) im.destroy();
  }
}
