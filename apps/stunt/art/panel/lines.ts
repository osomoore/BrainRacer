/** Faint height lines: one per integer height across the panel, baked once into a thin canvas (no per-frame drawing). */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry } from '../../core/types';
import { heightLines } from './labels';

export class HeightLinesArt {
  private img?: Phaser.GameObjects.Image;
  private key: string;

  constructor(private scene: Phaser.Scene, id: string, geom: PanelGeometry, minHeight: number) {
    const A = STUNT_ART.heightLines, u = geom.unitPx;
    const lines = heightLines(minHeight, geom.maxHeight, A.every);
    if (!lines.length) { this.key = ''; return; }
    const hi = lines[lines.length - 1].h, lo = lines[0].h;
    const hPx = Math.ceil((hi - lo + 1) * u);
    this.key = `stunt:hlines:${id}`;
    const tex = scene.textures.createCanvas(this.key, 8, hPx);
    if (!tex) return;
    const g = tex.getContext();
    for (const l of lines) {
      // line centre in the texture: heights count down from the top
      const y = (hi - l.h) * u + u / 2, t = l.strong ? A.pxStrong : A.px;
      g.fillStyle = `rgba(20,33,61,${A.shade * (l.strong ? 1.6 : 1)})`; g.fillRect(0, y - t / 2 + 1.5, 8, t);
      g.fillStyle = `rgba(255,255,255,${l.strong ? A.alphaStrong : A.alpha})`; g.fillRect(0, y - t / 2 - 0.5, 8, t);
    }
    tex.refresh();
    const x0 = geom.entryWallX, x1 = geom.exitWallX + geom.wallThick;
    this.img = scene.add.image(x0, geom.groundY - hi * u - u / 2, this.key).setOrigin(0, 0).setDisplaySize(x1 - x0, (hi - lo + 1) * u).setDepth(DEPTH.backdrop + 3);
  }

  destroy(): void {
    this.img?.destroy();
    if (this.key && this.scene.textures.exists(this.key)) this.scene.textures.remove(this.key);
  }
}
