import Phaser from 'phaser';
import { buildRig } from '../art';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { frogHop } from '../art/faery/buddyMotion';
import { preloadFaeryHeads } from '../art/faery/composite';
import { faeryPondArt } from '../art/faery/pondArt';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { Rng } from '../core/rng';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, vGradient } from '../run/common/draw';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const HEIGHT = 1080;
const WATERLINE = 698;

function pondBackdrop(scene: Phaser.Scene, w: number): string {
  return bakeKey(scene, 'faery:pondArt:backdrop:' + w, w, HEIGHT, (g) => {
    g.fillStyle = vGradient(g, HEIGHT, '#91cce2', '#eeecd0', [0.62, '#deeecf']);
    g.fillRect(0, 0, w, HEIGHT);
    for (const [crest, amp, color] of [[449, 69, '#adc9a3'], [547, 54, '#91b898'], [654, 39, '#7eaa80']] as const) {
      fl(g, color, (c) => {
        c.moveTo(0, HEIGHT);
        for (let x = 0; x <= w; x += 8) {
          c.lineTo(x, crest + Math.sin(x / w * Math.PI * 3 + crest) * amp);
        }
        c.lineTo(w, HEIGHT);
        c.closePath();
      });
    }
    const shore = (c: CanvasRenderingContext2D) => {
      c.moveTo(w * 0.22, 679);
      c.bezierCurveTo(w * 0.38, 631, w * 0.65, 600, w * 0.96, 630);
      c.bezierCurveTo(w * 1.09, 651, w * 1.05, 833, w * 0.96, 862);
      c.bezierCurveTo(w * 0.79, 942, w * 0.62, 905, w * 0.41, 922);
      c.bezierCurveTo(w * 0.24, 936, w * 0.25, 841, w * 0.19, 804);
      c.quadraticCurveTo(w * 0.12, 746, w * 0.22, 679);
      c.closePath();
    };
    fl(g, '#9aa56d', shore);
    g.save();
    g.translate(w * 0.004, WATERLINE - 684);
    g.fillStyle = vGradient(g, HEIGHT, '#b4ded4', '#4e8d96', [0.61, '#8fc7c2']);
    g.beginPath();
    shore(g);
    g.fill();
    g.restore();

    const rng = new Rng(931);
    g.save();
    g.beginPath();
    g.translate(w * 0.004, WATERLINE - 684);
    shore(g);
    g.clip();
    for (let i = 0; i < Math.round(w / 13); i++) {
      const x = rng.range(w * 0.18, w), y = rng.range(641, 916);
      line(g, x, y, x + rng.range(13, 83), y - 1.4, rng.range(1, 4), rng.pick(['#e5f3d461', '#b5ded681', '#55959954']));
    }
    g.restore();
    for (let i = 0; i < Math.round(w / 15); i++) {
      const x = rng.range(0, w), y = rng.range(970, HEIGHT);
      fl(g, rng.pick(['#60906d80', '#b2c78384', '#6c9f7480']), ell(x, y, rng.range(2, 16), rng.range(1, 4)));
    }
  });
}

export default class FaeryFrogPondArt extends Phaser.Scene {
  constructor() { super('FaeryFrogPondArt'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const { lilyPad, waterLily, cattails, steppingStone } = faeryPondArt;
    await paintedReady();
    await loadReviewArt(this, Object.values(faeryPondArt), params);
    if (!this.scene.isActive()) return;

    const w = params.get('split') === '1' ? 960 : 1920;
    this.cameras.main.setViewport((1920 - w) / 2, 0, w, HEIGHT);
    this.add.image(0, 0, pondBackdrop(this, w)).setOrigin(0);
    placeReviewArt(this, cattails, w * 0.865, 671, 0.83).setName('pond-cattails');
    placeReviewArt(this, cattails, w * 0.91, 900, 1.02).setFlipX(true).setAlpha(0.97);

    const rig = buildRig(this, 'faery', defaultModel(FAERY_CATALOG), 'side');
    rig.root.setPosition(w * 0.164, 804).setScale(0.73);
    this.add.ellipse(rig.root.x, 806, 121, 17, 0x49715b, 0.22);

    for (const [u, y, scale] of [[0.275, 807, 0.56], [0.385, 829, 0.63], [0.495, 852, 0.58]]) {
      placeReviewArt(this, steppingStone, w * u, y, scale).setName('pond-stepping-stone');
    }
    const frogX = w * 0.51;
    const frogPadY = WATERLINE + 27;
    const bloomX = w * 0.75;
    const bloomPadY = WATERLINE + 80;
    placeReviewArt(this, lilyPad, frogX, frogPadY, 1.03).setName('frog-lily-pad');
    placeReviewArt(this, lilyPad, bloomX, bloomPadY, 0.94).setFlipX(true);
    placeReviewArt(this, waterLily, bloomX, bloomPadY - 23, 0.8).setName('pond-water-lily');
    const frogY = frogPadY - 23;
    const frog = placeReviewArt(this, faeryBuddyArt.frog, frogX, frogY, 0.81).setName('pond-frog');
    if (params.get('hop') === '1') {
      const phase = { t: 0 };
      const hop = frogHop(frog, 57);
      this.tweens.add({
        targets: phase, t: 1, duration: 580, repeatDelay: 1300, repeat: -1,
        onUpdate: () => hop(phase.t),
      });
    }
    placeReviewArt(this, faeryBuddyArt.meadowFlowers, w * 0.12, 956, 0.9);
    placeReviewArt(this, faeryBuddyArt.meadowFlowers, w * 0.62, 1020, 0.72);
  }
}
