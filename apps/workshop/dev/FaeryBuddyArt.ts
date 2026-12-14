import Phaser from 'phaser';
import { buildRig } from '../art';
import { Q, partImage, type PartSpec } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { FAERY_GROUND } from '../art/faery/builderRig';
import { preloadFaeryHeads } from '../art/faery/composite';
import { OFFHAND } from '../art/faery/fit';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { Rng } from '../core/rng';
import { defaultModel } from '../logic/stats';
import { bakeKey, circ, ell, fl, vGradient } from '../run/common/draw';
import { meadowPath } from '../run/faery/kit/hedgeArt';

const HEIGHT = 1080;
const GROUND = 791;
const RIG_SCALE = 0.78;
const INK = '#253b38';
const candidateKey = (spec: PartSpec) => spec.key + ':review';

interface CandidateIndex {
  jobs: Record<string, { file: string; seeds: number[] }>;
}

function sunnySky(scene: Phaser.Scene, width: number): string {
  return bakeKey(scene, 'faery:buddy:sky:' + width, width, GROUND, (g) => {
    g.fillStyle = vGradient(g, GROUND, '#86cde6', '#fff2ba', [0.67, '#d9edcc']);
    g.fillRect(0, 0, width, GROUND);
    const sunX = width * 0.72, sunY = 180;
    fl(g, '#fff0ab30', circ(sunX, sunY, 111));
    fl(g, '#fff5bc40', circ(sunX, sunY, 84));
    fl(g, '#fff8cc', circ(sunX, sunY, 58));
    for (const [u, y, span] of [[0.02, 201, 270], [0.32, 140, 205], [0.81, 282, 310]]) {
      const x = width * u;
      fl(g, '#fffeed9c', (c) => {
        c.moveTo(x, y);
        c.bezierCurveTo(x + span * 0.22, y - 44, x + span * 0.45, y - 16, x + span * 0.57, y - 24);
        c.quadraticCurveTo(x + span * 0.83, y - 38, x + span, y + 6);
        c.bezierCurveTo(x + span * 0.65, y + 32, x + span * 0.22, y + 20, x, y);
        c.closePath();
      });
    }
    for (const [crest, amplitude, color] of [[507, 68, '#abc99b'], [647, 51, '#8ebd83'], [734, 39, '#80ab71']] as const) {
      fl(g, color, (c) => {
        c.moveTo(0, GROUND);
        for (let x = 0; x <= width; x += 8) {
          c.lineTo(x, crest + Math.sin(x / width * Math.PI * 3 + crest) * amplitude);
        }
        c.lineTo(width, GROUND);
        c.closePath();
      });
    }
  });
}

/** Stages the art batch at run scale, with optional local candidate PNGs. */
export default class FaeryBuddyArt extends Phaser.Scene {
  constructor() { super('FaeryBuddyArt'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const candidate = Number(params.get('candidate'));
    const shapes = params.get('art') === 'shapes';
    await paintedReady();
    if (import.meta.env.DEV && !shapes && Number.isInteger(candidate) && candidate >= 1 && candidate <= 4) {
      await this.loadCandidates(candidate);
    }
    if (!this.scene.isActive()) return;

    const split = params.get('split') === '1';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    this.add.image(0, 0, sunnySky(this, width)).setOrigin(0);
    const meadowY = GROUND - 37;
    this.add.tileSprite(0, meadowY, width, HEIGHT - meadowY, meadowPath(this)).setOrigin(0).setTint(0xfff1ce);

    const rng = new Rng(2712);
    for (let x = 42; x < width; x += 174) {
      this.place(faeryBuddyArt.meadowFlowers, x + rng.range(-24, 24), GROUND + rng.range(92, 209), rng.range(0.68, 0.98));
    }

    const treeX = width * (split ? 0.82 : 0.75);
    const shade = bakeKey(this, 'faery:buddy:shade', 384, 88, (g) => {
      fl(g, '#477b514a', ell(192, 44, 185, 34, -0.04));
      fl(g, '#477b513a', ell(230, 45, 131, 28, -0.04));
    });
    this.add.image(treeX - 113, GROUND + 18, shade);
    this.place(faeryBuddyArt.shadeTree, treeX, GROUND + 6, split ? 1 : 1.12).setName('sunny-shade-tree');
    this.place(faeryBuddyArt.warmRock, treeX - 41, GROUND + 44, 0.94);

    const faeryX = width * (split ? 0.34 : 0.40);
    this.add.ellipse(faeryX, GROUND + 5, 147, 21, 0x314c3b, 0.24);
    const model = defaultModel(FAERY_CATALOG);
    if (params.get('outfit') === 'winter') model.clothes = 'clothes.furCoat';
    const rig = buildRig(this, 'faery', model, 'side');
    rig.root.setPosition(faeryX, GROUND).setScale(RIG_SCALE);

    const hand = OFFHAND.side;
    const frogX = faeryX + hand.x * RIG_SCALE + 2;
    const frogY = GROUND + (hand.y - FAERY_GROUND) * RIG_SCALE;
    if (params.get('frog') === 'hop') {
      const startX = faeryX + 99;
      const frog = this.place(faeryBuddyArt.frog, startX, GROUND, 0.61).setName('hopping-frog');
      const progress = { t: 0 };
      this.tweens.add({
        targets: progress, t: 1, duration: 670, hold: 620, repeatDelay: 270, yoyo: true, repeat: -1,
        onUpdate: () => frog.setPosition(startX + 51 * progress.t, GROUND - Math.sin(progress.t * Math.PI) * 38),
      });
    } else {
      this.place(faeryBuddyArt.frog, frogX, frogY, 0.52).setName('hand-frog');
    }

    const squirrelX = width * (split ? 0.56 : 0.57);
    this.add.ellipse(squirrelX - 20, GROUND + 8, 88, 16, 0x314c3b, 0.22);
    this.place(faeryBuddyArt.squirrel, squirrelX, GROUND + 4, 0.74).setName('meadow-squirrel');
    const wren = this.place(faeryBuddyArt.wren, width * 0.65, GROUND - 195, 0.72).setName('flying-wren');
    this.tweens.add({ targets: wren, y: wren.y - 29, duration: 1350, ease: 'Sine.inOut', yoyo: true, repeat: -1 });

    const panel = this.add.rectangle(43, 30, 156, 66, 0xfff7dc, 0.95).setOrigin(0);
    panel.setStrokeStyle(2, 0x789468);
    this.place(faeryBuddyArt.butterfly, 82, 84, 0.68).setName('butterfly-wallet-icon');
    this.add.text(118, 62, '24', { fontFamily: 'Arial', fontSize: '34px', fontStyle: 'bold', color: INK }).setOrigin(0, 0.5);
    this.add.rectangle(43, 108, 156, 91, 0xfff7dc, 0.95).setOrigin(0).setStrokeStyle(2, 0x789468);
    this.place(faeryBuddyArt.pendant, 121, 120, 0.93).setName('pendant-swatch');
  }

  private place(spec: PartSpec, x: number, y: number, scale: number): Phaser.GameObjects.Image {
    const key = candidateKey(spec);
    const image = this.textures.exists(key)
      ? this.add.image(x, y, key).setOrigin(spec.ox / spec.w, spec.oy / spec.h)
      : partImage(this, spec, x, y);
    return image.setScale(scale / Q);
  }

  private async loadCandidates(slot: number): Promise<void> {
    const base = './art-candidates/';
    let index: CandidateIndex;
    try {
      const response = await fetch(base + 'index.json', { cache: 'no-store' });
      if (!response.ok) return;
      index = await response.json() as CandidateIndex;
    } catch {
      return;
    }
    if (!this.scene.isActive()) return;
    const assets = Object.values(faeryBuddyArt);
    let queued = 0;
    for (const spec of assets) {
      const job = index.jobs[spec.key];
      const seed = job?.seeds[slot - 1];
      if (seed === undefined || this.textures.exists(candidateKey(spec))) continue;
      this.load.image(candidateKey(spec), base + job.file + '/' + seed + '.png');
      queued++;
    }
    if (!queued) return;
    await new Promise<void>((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
  }
}
