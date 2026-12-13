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
const PARTS = { front: lineupParts('front'), side: lineupParts('side') };
const candidateKey = (spec: PartSpec): string => `${spec.key}:preview`;

interface LineupBuild {
  clothes: LineupOutfit;
  wings: 'wings.leaf' | 'wings.dragonfly';
  shoes: 'shoes.barefoot' | 'shoes.glass';
  wand: 'wand.sparkle' | 'wand.shrink';
}

const DEFAULT: LineupBuild = { clothes: 'clothes.leafDress', wings: 'wings.leaf', shoes: 'shoes.barefoot', wand: 'wand.sparkle' };
const WINTER: LineupBuild = { ...DEFAULT, clothes: 'clothes.furCoat' };
const PALACE: LineupBuild = { clothes: 'clothes.ballGown', wings: 'wings.dragonfly', shoes: 'shoes.glass', wand: 'wand.shrink' };

function layers(view: FaeryView, build: LineupBuild) {
  const parts = PARTS[view];
  const dress = {
    'clothes.leafDress': parts.leafDress,
    'clothes.furCoat': parts.winterDress,
    'clothes.ballGown': parts.ballGown,
  }[build.clothes];
  return {
    wings: build.wings === 'wings.dragonfly' ? parts.dragonfly : parts.wings,
    shoes: build.shoes === 'shoes.glass' ? parts.glass : null,
    wand: build.wand === 'wand.shrink' ? parts.shrink : parts.wand,
    dress,
  };
}

/** Add &batch=palace for the second set and &paint=1 for local ComfyUI candidates. */
export default class FaeryLineup extends Phaser.Scene {
  private builds: readonly LineupBuild[] = [];

  constructor() { super('FaeryLineup'); }

  preload(): void {
    const params = new URLSearchParams(location.search);
    this.builds = [DEFAULT, params.get('batch') === 'palace' ? PALACE : WINTER];
    for (const view of VIEWS) {
      this.load.image(`faery-lineup:head:${view}`, HEADS[view].url);
    }
    if (import.meta.env.DEV && params.get('paint') === '1') {
      const paint = new Set<PartSpec>();
      for (const view of VIEWS) {
        for (const build of this.builds) {
          const { dress, wings, shoes } = layers(view, build);
          paint.add(dress);
          paint.add(wings);
          if (shoes) paint.add(shoes);
        }
      }
      for (const spec of paint) {
        this.load.image(candidateKey(spec), `./art-candidates/${artFile(spec.key)}/${hashStr(spec.key)}.png`);
      }
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#eeedf6');
    const style = { fontFamily: 'Arial, sans-serif', fontSize: '42px', color: '#272f4c', fontStyle: 'bold' };
    for (const [column, view] of VIEWS.entries()) {
      this.add.text(670 + column * 650, 22, view === 'front' ? 'Front' : 'Profile', style).setOrigin(0.5, 0);
      for (const [row, build] of this.builds.entries()) {
        const x = 670 + column * 650;
        const y = 307 + row * 465;
        this.add.rectangle(x, y, 610, 440, 0xfafaff).setStrokeStyle(2, 0xd8d7e5);
        this.add.ellipse(x, y + 192, 162, 24, 0xd9d8e6, 0.65);
        this.character(x, y - 90, view, build);
      }
    }
    for (const [row, build] of this.builds.entries()) {
      const label = FAERY_VARIANTS.find(({ id }) => id === build.clothes)!.name;
      this.add.text(330, 305 + row * 465, label, style).setOrigin(1, 0.5);
    }
  }

  private character(x: number, y: number, view: FaeryView, build: LineupBuild): void {
    const { body, profileArm, profileSleeve } = PARTS[view];
    const { wings, dress, shoes, wand } = layers(view, build);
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
    if (shoes) add(shoes);
    const { width, neckX } = HEADS[view];
    root.add(this.add.image(0, 0, `faery-lineup:head:${view}`).setOrigin(neckX / width, 380 / 396).setScale(0.32));
    add(dress);
    add(wand);
    if (view === 'side') {
      add(profileArm);
      if (build.clothes === 'clothes.furCoat') add(profileSleeve);
    }
  }
}
