import Phaser from 'phaser';
import { buildRig } from '../art';
import { preloadFaeryHeads } from '../art/faery/composite';
import { faeryDarkWoodArt } from '../art/faery/darkWoodArt';
import { faeryFxAnchors } from '../art/faery/fxAnchors';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { Rng } from '../core/rng';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, vGradient } from '../run/common/draw';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const HEIGHT = 1080;
const GROUND = 793;
const RIG_SCALE = 0.82;
const LANTERNS = {
  moss: { id: 'lantern.glowMoss', color: 0xc6f0a1 },
  moon: { id: 'lantern.moonBeam', color: 0xd8ceff },
  sunrise: { id: 'lantern.sunrise', color: 0xffd07d },
} as const;

function clearing(scene: Phaser.Scene, width: number): string {
  return bakeKey(scene, 'faery:darkWood:clearing:' + width, width, HEIGHT, (g) => {
    g.fillStyle = vGradient(g, HEIGHT, '#253b55', '#77868b', [0.66, '#667a87']);
    g.fillRect(0, 0, width, HEIGHT);
    const rng = new Rng(1417);
    for (let x = -42; x < width + 50; x += rng.int(61, 100)) {
      const y = rng.range(323, 533);
      fl(g, rng.pick(['#4d6570', '#536c74', '#576e76']), (c) => {
        c.moveTo(x - 23, 739);
        c.quadraticCurveTo(x + 3, y + 95, x - 9, y);
        c.lineTo(x + 8, y);
        c.quadraticCurveTo(x + 16, y + 153, x + 24, 739);
        c.closePath();
      });
      fl(g, '#536b7460', ell(x, y + 2, 59, 78, 0.19));
    }
    fl(g, '#39575b', (c) => {
      c.moveTo(0, 729);
      c.bezierCurveTo(width * 0.25, 748, width * 0.34, 657, width * 0.72, 724);
      c.quadraticCurveTo(width * 0.88, 748, width, 704);
      c.lineTo(width, HEIGHT);
      c.lineTo(0, HEIGHT);
      c.closePath();
    });
    fl(g, '#756e68', (c) => {
      c.moveTo(0, 794);
      c.bezierCurveTo(width * 0.35, 745, width * 0.57, 789, width, 763);
      c.lineTo(width, 841);
      c.bezierCurveTo(width * 0.52, 880, width * 0.4, 798, 0, 871);
      c.closePath();
    });
    for (let i = 0; i < Math.round(width / 12); i++) {
      const x = rng.range(0, width), y = rng.range(907, HEIGHT);
      fl(g, rng.pick(['#52736e', '#63837a', '#344e53']), ell(x, y, rng.range(3, 18), rng.range(2, 4)));
    }
    for (let i = 0; i < Math.round(width / 32); i++) {
      const x = rng.range(0, width), y = rng.range(792, 827);
      line(g, x, y, x + rng.range(5, 19), y - 1, rng.range(1, 2.4), '#9f918057');
    }
  });
}

function lightTexture(scene: Phaser.Scene): string {
  return bakeKey(scene, 'faery:darkWood:glow', 192, 192, (g) => {
    const glow = g.createRadialGradient(96, 96, 2, 96, 96, 96);
    glow.addColorStop(0, '#ffffffcc');
    glow.addColorStop(0.35, '#ffffff69');
    glow.addColorStop(0.74, '#ffffff26');
    glow.addColorStop(1, '#ffffff00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 192, 192);
  });
}

export default class FaeryDarkWoodArt extends Phaser.Scene {
  constructor() { super('FaeryDarkWoodArt'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const { forkedOak, fern, hollowLog, breadcrumbs } = faeryDarkWoodArt;
    await paintedReady();
    await loadReviewArt(this, Object.values(faeryDarkWoodArt), params);
    if (!this.scene.isActive()) return;

    const split = params.get('split') === '1';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    this.add.image(0, 0, clearing(this, width)).setOrigin(0);

    const lanternParam = params.get('lantern');
    const lantern = lanternParam === 'moon' ? LANTERNS.moon : lanternParam === 'moss' ? LANTERNS.moss : LANTERNS.sunrise;
    const lit = lanternParam !== 'off';
    const faeryX = width * (split ? 0.36 : 0.40);
    const logX = width * (split ? 0.76 : 0.72);

    if (!split) {
      placeReviewArt(this, forkedOak, width * 0.24, 747, 0.72).setTint(0x8caaa9);
      placeReviewArt(this, forkedOak, width * 0.99, 774, 0.96).setTint(0xa4b9bd);
    }
    placeReviewArt(this, forkedOak, width * 0.13, 758, 0.89).setTint(0xc2d0d6);
    placeReviewArt(this, forkedOak, width * 0.83, 766, 1.03).setFlipX(true).setName('dark-oak');

    if (lit) {
      const light = lightTexture(this);
      this.add.image(faeryX + 152, GROUND + 25, light).setTint(lantern.color)
        .setScale(2.7, 0.58).setAlpha(0.64).setBlendMode(Phaser.BlendModes.ADD).setName('lantern-path-light');
      // The halo sits where the live screens drop the lantern's light: the bottom of the cropped frame, from
      // the shared anchor table. This scene used to compose its own point from LANTERN_FLOAT_DROP and
      // LANTERN_BODY_TOP, which lands near the TOP of the frame and so disagreed with the real room.
      // Empty build: only the wingtips vary per variant (FX_ANCHOR_ASPECT), and the rig is built further down.
      const { lanternBottom } = faeryFxAnchors('side', {}, { x: faeryX, y: GROUND }, RIG_SCALE);
      this.add.image(lanternBottom.x, lanternBottom.y, light).setTint(lantern.color)
        .setScale(1.54).setAlpha(0.28).setBlendMode(Phaser.BlendModes.ADD).setName('lantern-halo');
    }

    placeReviewArt(this, hollowLog, logX, GROUND + 5, 0.93).setName('dark-log');
    placeReviewArt(this, fern, width * 0.13, GROUND + 107, 0.92).setName('dark-fern');
    placeReviewArt(this, fern, width * 0.86, GROUND + 137, 1.06).setFlipX(true);
    placeReviewArt(this, breadcrumbs, faeryX + 146, GROUND + 39, 0.89).setName('dark-crumbs');
    placeReviewArt(this, breadcrumbs, faeryX + 242, GROUND + 30, 0.58).setFlipX(true).setAlpha(lit ? 1 : 0.58);

    this.add.ellipse(faeryX, GROUND + 3, 146, 17, 0x2c3945, 0.27);
    const model = defaultModel(FAERY_CATALOG);
    if (lit) model.lantern = lantern.id;
    const rig = buildRig(this, 'faery', model, 'side');
    rig.root.setPosition(faeryX, GROUND).setScale(RIG_SCALE);
  }
}
