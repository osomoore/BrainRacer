import Phaser from 'phaser';
import { faeryDarkWoodArt } from '../../art/faery/darkWoodArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { lightTexture } from './kit/darkWoodRunArt';
import { walkFaery } from './kit/wandStage';

const FACET = 'darkWood.light';
// Facet levels from content/faery/scenarios.ts: atLeast('glow', 3 | 6 | 9).
const NEEDED = [3, 6, 9] as const;
const WORLD_W = 2260;
const START_X = 160;

// The wood itself gets darker at every level; the pool of light she carries always scales the same way
// with her glow stat (see `poolScale` below), so a bigger lantern is needed to pierce the deeper dark.
const SKY: readonly [string, string][] = [
  ['#3c5674', '#7f8d93'],
  ['#28415a', '#596a73'],
  ['#182a3a', '#3b4951'],
];
const GROUND: readonly [string, string, string][] = [
  ['#5a7068', '#44585c', '#2c3c40'],
  ['#475c59', '#344547', '#202b2d'],
  ['#333f3f', '#212c2e', '#121a1a'],
];
const HILLS: readonly string[] = ['#3a5660', '#2a3e46', '#1b2a30'];
const OAK_TINT: readonly number[] = [0xc2d0d6, 0xa4b9bd, 0x8caaa9];

const darkWood: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'darkWood',
  async play(ctx) {
    const level = Math.min(NEEDED.length, Math.max(1, ctx.stage.params[FACET] ?? 1));
    const needed = NEEDED[level - 1];
    const glow = ctx.computed.stats.glow ?? 0;
    // Same mapping at every level: more glow -> a wider pool of light around her.
    const poolScale = Math.min(2.3, Math.max(0.5, 0.5 + glow * 0.13));
    const { rig, audio, rng } = ctx;
    const faery = rig.root;

    const stage = new SideStage(ctx, {
      worldW: WORLD_W,
      sky: SKY[level - 1],
      ground: GROUND[level - 1],
      hills: [{ color: HILLS[level - 1], h: 150, f: 0.24 }],
      clouds: 0,
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    faery.setScale(stage.k < 1 ? 0.78 : 0.9);

    // Forked oaks line the path on both sides; ferns and a hollow log dress the forest floor.
    for (const [x, flip, s] of [
      [-30, false, 0.86], [520, true, 1.0], [1040, false, 0.92], [1560, true, 1.05], [2060, false, 0.9],
    ] as const) {
      stage.put('back', faeryDarkWoodArt.forkedOak, x, -6, s).setFlipX(flip).setTint(OAK_TINT[level - 1]);
    }
    for (const [x, s] of [[220, 0.8], [760, 0.95], [1300, 0.85], [1820, 1.0]] as const) {
      stage.put('front', faeryDarkWoodArt.fern, x, 10, s + rng.range(-0.06, 0.06));
    }
    stage.put('front', faeryDarkWoodArt.hollowLog, 1180, 4, 0.95).setName('darkWood-log');

    // Breadcrumbs mark the way out; they start too dim to see and brighten as her light reaches them.
    const crumbXs = [360, 700, 1040, 1380, 1720, 2040];
    const crumbs = crumbXs.map((x) => ({
      x,
      img: stage.put('front', faeryDarkWoodArt.breadcrumbs, x, 10, 0.68 + rng.range(-0.05, 0.05)).setAlpha(0.08),
    }));

    // A soft warm pool of light on the ground, moving with her (the lantern's halo).
    const halo = ctx.scene.add.image(0, -34, lightTexture(ctx.scene))
      .setTint(0xffd79c).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55)
      .setScale(2.2 * poolScale, 0.5 * poolScale);
    faery.addAt(halo, 0);
    const reach = 96 * 2.2 * poolScale;
    const reveal = (x: number) => {
      for (const c of crumbs) {
        const t = Math.max(0, 1 - Math.abs(x - c.x) / reach);
        c.img.setAlpha(Math.min(1, 0.08 + 0.92 * t));
      }
    };

    stage.place(START_X);
    reveal(START_X);
    await walkFaery(stage, START_X + 140, 650);
    reveal(stage.car.x);

    const passed = ctx.result.passed;
    // The closer she was to enough light, the further she makes it before it gives out.
    const shortfall = Math.max(0, needed - glow);
    const giveUpDist = Math.max(140, 560 - shortfall * 70);
    const endX = passed ? WORLD_W - 160 : Math.min(stage.car.x + giveUpDist, WORLD_W - 420);

    rig.play('walk');
    audio.sfx('step', { volume: 0.38 });
    const fromX = stage.car.x;
    await along(ctx, passed ? 2600 : 1500, (t) => {
      const x = fromX + (endX - fromX) * t;
      stage.setCarX(x);
      faery.y = -Math.abs(Math.sin(t * Math.PI * 6)) * 4;
      reveal(x);
    }, 'Sine.easeInOut');
    faery.setY(0);
    rig.play('idle');

    if (!passed) {
      // Too dark to see: the pool of light shrinks almost to nothing and the crumbs vanish with it.
      await ctx.tween({
        targets: halo, scaleX: halo.scaleX * 0.4, scaleY: halo.scaleY * 0.4, alpha: 0.26, duration: 420, ease: 'Sine.easeIn',
      });
      for (const c of crumbs) ctx.scene.tweens.add({ targets: c.img, alpha: 0.04, duration: 420 });
      await ctx.tween({ targets: faery, angle: -6, duration: 220, yoyo: true, repeat: 2, ease: 'Sine.inOut' });
      faery.setAngle(0);
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // The crumbs lead to a bright little clearing: the light widens one more time before she skips off happily.
    await ctx.tween({
      targets: halo, scaleX: halo.scaleX * 1.4, scaleY: halo.scaleY * 1.4, alpha: 0.72, duration: 500, ease: 'Sine.easeOut',
    });
    for (const c of crumbs) c.img.setAlpha(1);
    rig.play('celebrate');
    stage.fx.burst(stage.layers.front, 'sparkle', faery.x, faery.y - 60, 8, { tint: 0xffe9b0 });
    audio.sfx('sparkle', { volume: 0.55 });
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default darkWood;
