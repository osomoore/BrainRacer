import { successFx } from './kit/successFx';
import { faeryBuddyArt } from '../../art/faery/buddyArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { castWand, walkFaery } from './kit/wandStage';

const COOL = 'sunnyMeadow.cool';
// Level 1 allows a touch of warmth; level 2 wants none at all.
const MAX_WARMTH = [1, 0] as const;
const START_X = 260;
const ROCK_X = 900;
const TREE_X = 1680;

const sunnyMeadow: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'sunnyMeadow',
  async play(ctx) {
    const level = Math.max(1, Math.min(MAX_WARMTH.length, ctx.stage.params[COOL] ?? 1));
    const limit = MAX_WARMTH[level - 1];
    const warmth = ctx.computed.stats.warmth ?? 0;
    // How far over the limit she is drives how badly (and how soon) the heat gets to her.
    const excess = Math.max(0, warmth - limit);
    const stage = new SideStage(ctx, {
      worldW: TREE_X + 420,
      sky: ['#bfe7f6', '#ffe49a'],
      sun: true,
      segments: [],
      hills: [
        { color: '#b9d08a', h: 168, f: 0.2, waves: 2, dy: 36 },
        { color: '#9ec477', h: 116, f: 0.33, waves: 2, seed: 6, dy: 8 },
      ],
      clouds: 1,
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.8 : 0.93);
    stage.add('back', ctx.scene.add.tileSprite(0, -34, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));

    // The shade tree waits at the far end: the thing she is trying to comfortably reach.
    stage.put('back', faeryBuddyArt.shadeTree, TREE_X, -16, stage.k < 1 ? 0.76 : 0.88).setName('faery-shade-tree');
    for (const [x, y, s] of [[380, 26, 0.72], [640, 16, 0.6], [1180, 30, 0.68], [1430, 18, 0.58]] as const) {
      stage.put('back', faeryBuddyArt.meadowFlowers, x + ctx.rng.int(-30, 30), y, s + ctx.rng.range(-0.08, 0.08));
    }
    // The one baking-hot rock in the whole field - a frog has claimed it anyway.
    stage.put('front', faeryBuddyArt.warmRock, ROCK_X, 8, 0.95).setName('faery-warm-rock');
    stage.put('front', faeryBuddyArt.frog, ROCK_X - 4, -4, 0.42).setAngle(-4);
    const butterfly = stage.put('front', faeryBuddyArt.butterfly, 1050, -62, 0.85);
    ctx.scene.tweens.add({ targets: butterfly, y: butterfly.y - 16, duration: 820, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const wren = stage.put('back', faeryBuddyArt.wren, TREE_X - 70, -300, 0.5).setFlipX(true);
    ctx.scene.tweens.add({ targets: wren, y: wren.y - 6, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    stage.lead = 0.34;
    stage.place(START_X);

    const hasCool = ctx.computed.tags.has('element:ice');
    await walkFaery(stage, ROCK_X - 260, 1250);
    if (hasCool) {
      await castWand(stage, { x: faery.x, y: -90 }, 0xbdf3ff);
      stage.fx.burst(stage.layers.front, 'snow', faery.x, -70, 7);
      audio.sfx('sparkle', { volume: 0.4 });
    }

    if (!ctx.result.passed) {
      // The hotter she is, the less of the field she manages before giving up - she never makes the shade.
      const travel = Math.max(90, 360 - excess * 60);
      const giveUpX = faery.x + travel;
      rig.play('walk');
      audio.sfx('step', { volume: 0.35 });
      const fromX = faery.x;
      await along(ctx, 700, (t) => {
        faery.setPosition(fromX + (giveUpX - fromX) * t, -Math.abs(Math.sin(t * Math.PI * 3)) * 5 * (1 - t));
      }, 'Sine.easeOut');
      faery.setY(0);
      rig.play('idle');
      audio.sfx('sad');
      stage.fx.burst(stage.layers.front, 'drops', faery.x, -36, 4 + Math.min(6, Math.round(excess * 2)), { tint: 0xbfe6ff });
      // A slow side-to-side fan, scaled a little by how overdressed she is.
      await ctx.tween({
        targets: faery, angle: 11, duration: 260, yoyo: true,
        repeat: Math.min(4, 1 + Math.floor(excess)), ease: 'Sine.inOut',
      });
      faery.setAngle(0);
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    await walkFaery(stage, TREE_X - 110, 1500);
    rig.play('celebrate');
    successFx(stage, { x: TREE_X, y: -220 }, 'leaves');
    audio.sfx('sparkle', { volume: 0.55 });
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default sunnyMeadow;
