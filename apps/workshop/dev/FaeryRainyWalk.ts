import Phaser from 'phaser';
import { buildRig } from '../art';
import { preloadFaeryHeads } from '../art/faery/composite';
import { faeryFxAnchors } from '../art/faery/fxAnchors';
import { rainShelter } from '../art/faery/rainShelter';
import { paintedReady, preloadPaintedArt } from '../art/paint/painted';
import { FAERY_CATALOG } from '../content/faery/catalog';
import { Rng } from '../core/rng';
import { defaultModel } from '../logic/stats';
import { bakeKey, ell, fl, line, prop, vGradient } from '../run/common/draw';
import { P } from '../run/common/props';
import { MEADOW_DEPTH, meadowPath } from '../run/faery/kit/hedgeArt';

const HEIGHT = 1080;
const GROUND = 803;
const RIG_SCALE = 0.9;
const SHELTER_SCALE = 1.44;

interface Cover { left: number; right: number; y: number }
interface Drop { sprite: Phaser.GameObjects.Image; x: number; y: number; speed: number }

function hills(scene: Phaser.Scene, width: number): string {
  return bakeKey(scene, 'faery:rainyWalk:hills:' + width, width, GROUND, (g) => {
    g.fillStyle = vGradient(g, GROUND, '#768da8', '#ceddda', [0.7, '#b2c8cc']);
    g.fillRect(0, 0, width, GROUND);
    for (const [u, y, span] of [[-0.16, 128, 690], [0.46, 198, 850], [0.88, 99, 590]]) {
      const x = width * u;
      fl(g, '#c6d3dd54', (c) => {
        c.moveTo(x, y);
        c.bezierCurveTo(x + span * 0.24, y - 26, x + span * 0.38, y + 12, x + span * 0.49, y - 28);
        c.bezierCurveTo(x + span * 0.66, y - 69, x + span * 0.89, y - 30, x + span, y + 9);
        c.bezierCurveTo(x + span * 0.77, y + 54, x + span * 0.23, y + 41, x, y + 31);
        c.closePath();
      });
    }

    for (const [crest, depth, color] of [[514, 73, '#8da8ad'], [623, 54, '#789b9a'], [727, 43, '#65877c']] as const) {
      fl(g, color, (c) => {
        c.moveTo(0, GROUND);
        for (let x = 0; x <= width; x += 8) {
          const t = x / width;
          const y = crest + Math.sin(t * Math.PI * 4 + crest) * depth + Math.cos(t * Math.PI * 2) * 31;
          c.lineTo(x, y);
        }
        c.lineTo(width, GROUND);
        c.closePath();
      });
    }
  });
}

function puddle(scene: Phaser.Scene): string {
  return bakeKey(scene, 'faery:rainyWalk:puddle', 196, 46, (g) => {
    fl(g, '#4d6a71', (c) => {
      c.moveTo(7, 27);
      c.bezierCurveTo(16, 16, 45, 18, 65, 10);
      c.bezierCurveTo(94, -1, 104, 18, 127, 15);
      c.bezierCurveTo(174, 9, 211, 24, 179, 32);
      c.bezierCurveTo(159, 39, 112, 32, 85, 40);
      c.bezierCurveTo(55, 47, 8, 38, 7, 27);
    });
    fl(g, '#89b7cb', ell(88, 26, 68, 9, -0.03));
    line(g, 112, 23, 150, 22, 2, '#d3e6eb');
  });
}

/** Art-only stage for examining the existing profile rig and the independent rain layers. */
export default class FaeryRainyWalk extends Phaser.Scene {
  constructor() { super('FaeryRainyWalk'); }

  preload(): void {
    preloadFaeryHeads(this);
    preloadPaintedArt();
  }

  async create(): Promise<void> {
    await paintedReady();
    if (!this.scene.isActive()) return;
    const params = new URLSearchParams(location.search);
    const split = params.get('split') === '1';
    const outfit = params.get('outfit') ?? 'winter';
    const width = split ? 960 : 1920;
    this.cameras.main.setViewport((1920 - width) / 2, 0, width, HEIGHT);
    this.cameras.main.setBackgroundColor('#768da8');
    this.add.image(0, 0, hills(this, width)).setOrigin(0);

    const rng = new Rng(613);
    const meadowY = GROUND - 45;
    for (let x = 48; x < width; x += 174) {
      const tree = P.tree(rng.pick(['#628e7c', '#759d88', '#638b83']));
      prop(this, null, tree, x + rng.range(-36, 36), meadowY + rng.range(-6, 6), rng.range(0.25, 0.48)).setAlpha(0.6);
    }
    this.add.tileSprite(0, meadowY, width, MEADOW_DEPTH, meadowPath(this)).setOrigin(0).setTint(0xc0cdd0);

    const shelterX = width * (split ? 0.68 : 0.64);
    const approachX = width * (split ? 0.27 : 0.36);
    const faeryX = outfit === 'shelter' ? shelterX + 17 : approachX;
    const shelter = prop(this, null, rainShelter, shelterX, GROUND - 11, SHELTER_SCALE).setName('rain-shelter');
    const splashSpots = [
      { x: width * 0.13, y: GROUND + 18, s: 0.72 },
      { x: (approachX + shelterX) / 2 - 50, y: GROUND + 39, s: 0.92 },
      { x: shelterX + 219, y: GROUND + 20, s: 0.62 },
    ];
    for (const { x, y, s } of splashSpots) this.add.image(x, y, puddle(this)).setScale(s);
    for (let x = 28; x < width; x += 125) {
      const flower = P.flower(rng.pick(['#dfb4ca', '#e8d2ac', '#c0c8e8']));
      prop(this, null, flower, x + rng.range(-20, 20), GROUND + rng.range(66, 137), rng.range(0.8, 1.35)).setAlpha(0.84);
    }
    this.add.ellipse(faeryX, GROUND + 4, 131, 18, 0x344846, 0.29);

    const model = defaultModel(FAERY_CATALOG);
    const umbrella = outfit === 'umbrella';
    if (outfit !== 'shelter') model.clothes = 'clothes.furCoat';
    if (umbrella) model.extra = 'extra.umbrella';
    const rig = buildRig(this, 'faery', model, 'side');
    rig.root.setPosition(faeryX, GROUND).setScale(RIG_SCALE);

    // A gap in the moving drops preserves the dry space behind each canopy.
    const covers: Cover[] = [{
      left: shelterX - 190 * SHELTER_SCALE, right: shelterX + 177 * SHELTER_SCALE,
      y: shelter.y - 223 * SHELTER_SCALE,
    }];
    if (umbrella) {
      const { pixieHand } = faeryFxAnchors('side', model, { x: faeryX, y: GROUND }, RIG_SCALE);
      covers.push({
        left: pixieHand.x - 105 * RIG_SCALE, right: pixieHand.x + 65 * RIG_SCALE,
        // The canopy sits above the grip, not at it.
        y: pixieHand.y - 165 * RIG_SCALE,
      });
    }
    this.rain(width, rng, covers, splashSpots);
  }

  private rain(width: number, rng: Rng, covers: Cover[], splashSpots: { x: number; y: number }[]): void {
    const streak = bakeKey(this, 'faery:rainyWalk:rain', 13, 31, (g) => {
      line(g, 11, 2, 3, 27, 2, '#e6f5ff');
    });
    const ring = bakeKey(this, 'faery:rainyWalk:ripple', 44, 14, (g) => {
      g.beginPath();
      g.ellipse(22, 7, 20, 5, 0, 0, 2 * Math.PI);
      g.strokeStyle = '#ddf4ff';
      g.lineWidth = 2;
      g.stroke();
    });
    const falling = this.add.container().setName('rain-layer');
    const drops: Drop[] = Array.from({ length: Math.round(width / 12) }, () => ({
      sprite: this.add.image(0, 0, streak).setAlpha(rng.range(0.19, 0.48)).setScale(rng.range(0.55, 1.05)),
      x: rng.range(0, width), y: rng.range(0, GROUND + 22), speed: rng.range(360, 590),
    }));
    falling.add(drops.map((drop) => drop.sprite));
    const runoff = covers.flatMap(({ left, right, y }) => [
      { x: left - 4, y, targetY: GROUND + 16 }, { x: right + 4, y, targetY: GROUND + 8 },
    ]).map(({ x, y, targetY }, index) => ({
      x, y, targetY, offset: index * 0.37,
      sprite: this.add.image(x, y, streak).setScale(0.6).setAngle(16).setAlpha(0.8),
    }));
    falling.add(runoff.map((drop) => drop.sprite));
    const ripples = splashSpots.map(({ x, y }, index) => ({
      offset: index * 0.37, sprite: this.add.image(x, y, ring),
    }));
    falling.add(ripples.map((ripple) => ripple.sprite));

    let elapsed = 0;
    const animate = (_time: number, delta: number) => {
      const dt = Math.min(delta, 50) / 1000;
      elapsed += dt;
      for (const drop of drops) {
        drop.y += drop.speed * dt;
        drop.x -= drop.speed * 0.26 * dt;
        if (drop.y > GROUND + 22 || drop.x < -15) {
          drop.x = rng.range(0, width + 165);
          drop.y = -16;
        }
        const covered = covers.some(({ left, right, y }) => drop.x > left && drop.x < right && drop.y > y);
        drop.sprite.setPosition(drop.x, drop.y).setVisible(!covered);
      }
      for (const drop of runoff) {
        const phase = (elapsed * 1.25 + drop.offset) % 1;
        drop.sprite.setPosition(drop.x - 8 * phase, drop.y + (drop.targetY - drop.y) * phase ** 2);
        drop.sprite.setVisible(phase < 0.88);
      }
      for (const { offset, sprite } of ripples) {
        const phase = (elapsed * 0.9 + offset) % 1;
        sprite.setScale(0.3 + phase * 0.8).setAlpha((1 - phase) * 0.72);
      }
    };
    animate(0, 0);
    this.events.on(Phaser.Scenes.Events.UPDATE, animate);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, animate));
  }
}
