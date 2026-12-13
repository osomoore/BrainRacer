import Phaser from 'phaser';
import { partImage, Q, type PartSpec } from '../art/bake';
import { lineupParts, type FaeryView, type LineupOutfit } from '../art/faery/lineupParts';
import frontHead from '../art/faery/heads/front.png';
import sideHead from '../art/faery/heads/side.png';
import { artFile } from '../art/paint/jobs';
import { hashStr } from '../art/geom';
import { FAERY_VARIANTS } from '../content/faery/variants';

const HEADS = {
  front: { url: frontHead, width: 310, neckX: 171 },
  side: { url: sideHead, width: 352, neckX: 182 },
};
const VIEWS = ['front', 'side'] as const;
const OUTFITS = ['clothes.leafDress', 'clothes.furCoat'] as const;
const PARTS = { front: lineupParts('front'), side: lineupParts('side') };
const candidateKey = (spec: PartSpec): string => `${spec.key}:preview`;

/** Compare matching layers at the same scale. Add &paint=1 for local ComfyUI candidates. */
export default class FaeryLineup extends Phaser.Scene {
  constructor() { super('FaeryLineup'); }

  preload(): void {
    for (const view of VIEWS) {
      this.load.image(`faery-lineup:head:${view}`, HEADS[view].url);
    }
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('paint') === '1') {
      for (const { wings, leafDress, winterDress } of Object.values(PARTS)) {
        for (const spec of [wings, leafDress, winterDress]) {
          this.load.image(candidateKey(spec), `./art-candidates/${artFile(spec.key)}/${hashStr(spec.key)}.png`);
        }
      }
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#eeedf6');
    const style = { fontFamily: 'Arial, sans-serif', fontSize: '42px', color: '#272f4c', fontStyle: 'bold' };
    for (const [column, view] of VIEWS.entries()) {
      this.add.text(670 + column * 650, 22, view === 'front' ? 'Front' : 'Profile', style).setOrigin(0.5, 0);
      for (const [row, outfit] of OUTFITS.entries()) {
        const x = 670 + column * 650;
        const y = 307 + row * 465;
        this.add.rectangle(x, y, 610, 440, 0xfafaff).setStrokeStyle(2, 0xd8d7e5);
        this.add.ellipse(x, y + 192, 162, 24, 0xd9d8e6, 0.65);
        this.character(x, y - 90, view, outfit);
      }
    }
    for (const [row, outfit] of OUTFITS.entries()) {
      const label = FAERY_VARIANTS.find(({ id }) => id === outfit)!.name;
      this.add.text(330, 305 + row * 465, label, style).setOrigin(1, 0.5);
    }
  }

  private character(x: number, y: number, view: FaeryView, outfit: LineupOutfit): void {
    const { wings, body, leafDress, winterDress, wand, profileArm, profileSleeve } = PARTS[view];
    const winter = outfit === 'clothes.furCoat';
    const root = this.add.container(x, y).setScale(1.06);
    const add = (spec: PartSpec): void => {
      const candidate = candidateKey(spec);
      const image = this.textures.exists(candidate)
        ? this.add.image(0, 0, candidate).setOrigin(spec.ox / spec.w, spec.oy / spec.h).setScale(1 / Q)
        : partImage(this, spec);
      root.add(image);
    };
    add(wings);
    add(body);
    const { width, neckX } = HEADS[view];
    root.add(this.add.image(0, 0, `faery-lineup:head:${view}`).setOrigin(neckX / width, 380 / 396).setScale(0.32));
    add(winter ? winterDress : leafDress);
    add(wand);
    if (view === 'side') {
      add(profileArm);
      if (winter) add(profileSleeve);
    }
  }
}
