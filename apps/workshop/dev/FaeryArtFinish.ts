import Phaser from 'phaser';
import { buildRig } from '../art';
import type { PartSpec } from '../art/bake';
import { faeryBuddyArt } from '../art/faery/buddyArt';
import { faeryMagicArt } from '../art/faery/lateMagicArt';
import { faeryTravelArt } from '../art/faery/lateTravelArt';
import { faeryWindArt } from '../art/faery/lateWindArt';
import { preloadFaeryHeads } from '../art/faery/composite';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, vGradient } from '../run/common/draw';
import { loadReviewArt, placeReviewArt } from './faery/candidateArt';

const HEIGHT = 1080;
const GROUND = 804;
const RIG_SCALE = 0.8;
const SETS = ['wind', 'tower', 'bridge', 'beanstalk', 'coach', 'gold'] as const;

export default class FaeryArtFinish extends Phaser.Scene {
  constructor() { super('FaeryArtFinish'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const set = SETS.find((name) => name === params.get('set')) ?? 'wind';
    const art = set === 'wind' ? faeryWindArt : set === 'coach' || set === 'gold' ? faeryMagicArt : faeryTravelArt;
    await paintedReady();
    await loadReviewArt(this, Object.values(art), params);
    if (!this.scene.isActive()) return;

    const split = params.get('split') === '1';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    const sky = set === 'wind' ? '#a8d9e8' : set === 'gold' ? '#f4d995' : '#a9d8eb';
    const ground = set === 'wind' ? '#9abf8c' : '#88b77c';
    const bg = bakeKey(this, `faery:finish:${set}:${width}`, width, HEIGHT, (g) => {
      g.fillStyle = vGradient(g, HEIGHT, sky, '#edf2d9', [0.72, '#c8dfbd']);
      g.fillRect(0, 0, width, HEIGHT);
      fl(g, '#fff1c9a0', ell(width * 0.77, 185, 70, 70));
      for (const [x, y, w] of [[0.08, 574, 0.42], [0.46, 623, 0.39], [0.91, 562, 0.46]]) {
        fl(g, '#8ebd9b70', (c) => {
          c.moveTo(width * x - width * w, GROUND);
          c.quadraticCurveTo(width * x, y - 88, width * x + width * w, GROUND);
          c.closePath();
        });
      }
      g.fillStyle = ground;
      g.fillRect(0, GROUND, width, HEIGHT - GROUND);
      for (let x = 16; x < width; x += 46) line(g, x, GROUND + 6, x - 6, GROUND - 11, 3, '#618e68');
    });
    this.add.image(0, 0, bg).setOrigin(0);

    const model = defaultModel(FAERY_CATALOG);
    const reveal = params.get('state') === 'after';
    const fx = width * (split ? 0.28 : 0.31);
    if (set === 'coach') model.wand = 'wand.enlarge';
    const rig = buildRig(this, 'faery', model, 'side');
    rig.root.setPosition(fx, GROUND).setScale(RIG_SCALE);
    this.add.ellipse(fx, GROUND + 4, 132, 17, 0x47624a, 0.22);

    const put = (spec: PartSpec, x: number, y: number, scale: number) =>
      placeReviewArt(this, spec, x, y, scale);
    const px = width * (split ? 0.73 : 0.72);
    switch (set) {
      case 'wind':
        put(faeryWindArt.windCloud, width * 0.72, 253, 0.82).setName('wind-cloud');
        if (reveal) {
          put(faeryBuddyArt.meadowFlowers, px, GROUND + 3, 0.88).setName('calm-flowers');
        } else {
          const gust = put(faeryWindArt.windRibbon, width * 0.57, 456, 0.84).setName('wind-ribbon');
          this.tweens.add({ targets: gust, x: gust.x + 67, alpha: 0.6, duration: 1200, ease: 'Sine.inOut', yoyo: true, repeat: -1 });
          put(faeryWindArt.windGrass, px, GROUND + 3, 0.89).setName('wind-flowers');
        }
        break;
      case 'tower':
        put(faeryTravelArt.tower, px, GROUND + 2, 1.04).setName('tower');
        break;
      case 'bridge': {
        const stream = bakeKey(this, 'faery:finish:stream', 422, 206, (g) => {
          fl(g, '#7fbbbe', (c) => {
            c.moveTo(76, 5);
            c.bezierCurveTo(169, 36, 310, 7, 347, 32);
            c.bezierCurveTo(437, 86, 324, 155, 404, 202);
            c.lineTo(36, 202);
            c.bezierCurveTo(127, 137, 0, 80, 76, 5);
            c.closePath();
          });
          for (const [x, y, length] of [[73, 54, 81], [212, 80, 91], [85, 137, 62], [182, 164, 100]]) {
            line(g, x, y, x + length, y - 2, 3, '#d0e4d9');
          }
        });
        this.add.image(px - 53, GROUND - 30, stream).setOrigin(0.5, 0);
        put(faeryTravelArt.bridge, px - 58, GROUND + 57, 0.91).setName('bridge');
        put(faeryTravelArt.troll, width * 0.89, GROUND + 5, 0.86).setFlipX(true).setName('troll');
        break;
      }
      case 'beanstalk':
        put(faeryTravelArt.cloudPlatform, px + 48, 294, 0.79).setName('cloud-landing');
        put(faeryTravelArt.beanstalk, px, GROUND + 1, 1.02).setName('beanstalk');
        break;
      case 'coach':
        if (reveal) {
          put(faeryMagicArt.coach, px - 28, GROUND + 2, 1.02).setName('coach');
        } else {
          put(faeryMagicArt.pumpkin, px - 28, GROUND + 2, 0.83).setName('pumpkin');
        }
        break;
      case 'gold':
        put(faeryMagicArt.spinningWheel, px - 32, GROUND + 2, 0.91).setName('spinning-wheel');
        if (reveal) {
          put(faeryMagicArt.gold, px + 127, GROUND + 4, 0.94).setName('gold');
        } else {
          put(faeryMagicArt.straw, px + 127, GROUND + 4, 0.94).setName('straw');
        }
        break;
    }
  }
}
