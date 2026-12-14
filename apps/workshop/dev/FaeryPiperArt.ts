import Phaser from 'phaser';
import { buildRig } from '../art';
import { preloadFaeryHeads } from '../art/faery/composite';
import { cottageInterior, faeryPiperArt } from '../art/faery/piperArt';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { Rng } from '../core/rng';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, vGradient } from '../run/common/draw';
import { littleMouse } from '../run/faery/kit/mouseDoorArt';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const HEIGHT = 1080;
const GROUND = 816;

function villageLane(scene: Phaser.Scene, width: number): string {
  return bakeKey(scene, 'faery:piedPiper:lane:' + width, width, HEIGHT, (g) => {
    g.fillStyle = vGradient(g, HEIGHT, '#bfdbdf', '#ffe9bd', [0.63, '#f0e8cb']);
    g.fillRect(0, 0, width, HEIGHT);
    for (const [u, y, sx, sy] of [[0.16, 230, 141, 29], [0.31, 213, 96, 24], [0.75, 183, 116, 27], [0.94, 209, 147, 30]]) {
      fl(g, '#fff7e078', ell(width * u, y, sx, sy, -0.04));
    }
    for (const [crest, height, color] of [[519, 75, '#b7c69c'], [672, 56, '#91b494']] as const) {
      fl(g, color, (c) => {
        c.moveTo(0, HEIGHT);
        for (let x = 0; x <= width; x += 8) {
          c.lineTo(x, crest + Math.sin(crest + x / width * Math.PI * 3) * height);
        }
        c.lineTo(width, HEIGHT);
        c.closePath();
      });
    }
    const rng = new Rng(7685);
    for (let x = 4; x < width + 60; x += rng.range(61, 97)) {
      fl(g, rng.pick(['#7ba57d', '#86ad84', '#73a17b']), ell(x, rng.range(735, 759), rng.range(55, 91), rng.range(40, 69), -0.07));
    }
    g.fillStyle = '#81aa81';
    g.fillRect(0, 759, width, HEIGHT - 759);
    fl(g, '#ccb89b', (c) => {
      c.moveTo(0, 786);
      c.bezierCurveTo(width * 0.31, 752, width * 0.65, 789, width, 770);
      c.lineTo(width, 881);
      c.bezierCurveTo(width * 0.67, 923, width * 0.35, 871, 0, 907);
      c.closePath();
    });
    for (let i = 0; i < Math.round(width / 17); i++) {
      const x = rng.range(0, width);
      const y = rng.range(798, 862);
      fl(g, rng.pick(['#ad987572', '#e5caa27d', '#c5a98978']), ell(x, y, rng.range(2, 8), rng.range(1, 3)));
    }
    for (let i = 0; i < Math.round(width / 20); i++) {
      const x = rng.range(0, width);
      const y = rng.range(924, 1070);
      fl(g, '#60977385', ell(x, y, rng.range(3, 12), rng.range(2, 5)));
      line(g, x, y - 1, x + rng.range(-3, 3), y - 6, 1.6, '#71a16b');
    }
  });
}

export default class FaeryPiperArt extends Phaser.Scene {
  constructor() { super('FaeryPiperArt'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const { cottageDoor, walkingMouse, cobbledEdge } = faeryPiperArt;
    await paintedReady();
    await loadReviewArt(this, Object.values(faeryPiperArt), params);
    if (!this.scene.isActive()) return;

    const split = params.get('split') === '1';
    const peek = params.get('pose') === 'peek';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    this.add.image(0, 0, villageLane(this, width)).setOrigin(0);

    const doors = split ? [0.17, 0.45, 0.82] : [0.13, 0.32, 0.53, 0.76, 0.92];
    const mousePeek = littleMouse();
    for (const [i, u] of doors.entries()) {
      const doorX = width * u;
      const doorY = 777 - (i % 2) * 11;
      const scale = i % 2 ? 0.8 : 0.89;
      placeReviewArt(this, cottageInterior, doorX, doorY, scale);
      const door = placeReviewArt(this, cottageDoor, doorX, doorY, scale);
      door.setName('piper-door');
      if (i % 2) door.setTint(0xf2e6ff).setFlipX(true);
      if (peek || i === 0) placeReviewArt(this, mousePeek, doorX, doorY - 16, 0.45).setName('piper-peek');
    }
    for (let x = 38; x < width + 180; x += 225) {
      const y = 897 + Math.sin(x / width * Math.PI * 3) * 11;
      placeReviewArt(this, cobbledEdge, x, y, 0.79).setName('piper-cobbles');
    }

    const faeryX = width * (peek ? 0.66 : 0.61);
    const rig = buildRig(this, 'faery', defaultModel(FAERY_CATALOG), 'side');
    rig.root.setPosition(faeryX, GROUND).setScale(0.76);
    const faeryShadow = this.add.ellipse(faeryX, GROUND + 5, 139, 19, 0x575342, 0.22);
    this.children.bringToTop(rig.root);
    if (peek) return;

    const stride = split ? 91 : 112;
    const mice = Array.from({length:4}, (_, i) => {
      const x = faeryX - (i + 1) * stride - 15;
      const y = GROUND + 10 + (i % 2) * 9;
      const shadow = this.add.ellipse(x, y + 5, 63, 12, 0x625846, 0.2);
      const sprite = placeReviewArt(this, walkingMouse, x, y, 0.48 + (i % 3) * 0.02).setName('piper-parade-mouse');
      if (i % 2) sprite.setTint(i === 1 ? 0xe4efff : 0xffe8d8);
      return { x, y, shadow, sprite };
    });

    rig.play('walk');
    const phase = { t: 0 };
    this.tweens.add({
      targets: phase, t: 1, duration: 2400, repeat: -1,
      onUpdate: () => {
        const advance = (split ? 79 : 128) * phase.t;
        rig.root.setX(faeryX + advance);
        faeryShadow.setX(faeryX + advance);
        for (const [i, mouse] of mice.entries()) {
          const step = Math.sin(phase.t * Math.PI * 12 - i * 0.7);
          const hop = 5 * Math.abs(step);
          mouse.sprite.setPosition(mouse.x + advance, mouse.y - hop).setAngle(step * 2.5);
          mouse.shadow.setX(mouse.x + advance).setAlpha(0.21 - hop * 0.016);
        }
      },
    });
  }
}
