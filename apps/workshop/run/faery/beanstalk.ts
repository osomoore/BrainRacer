import { successFx } from './kit/successFx';
import { faeryTravelArt } from '../../art/faery/lateTravelArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { castWand, walkFaery } from './kit/wandStage';

const FACET = 'beanstalk.grow';
// Facet levels from content/faery/scenarios.ts: tag('element:earth'), then + atLeast('climb', 4 | 7).
const NEEDED = [0, 4, 7] as const;
const BEAN_X = 1280;
const WORLD_W = 1860;
// How tall the grown stalk stands at each level; the climb gets longer to match.
const STALK_SCALE = [0.6, 0.92, 1.28] as const;

const beanstalk: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'beanstalk',
  async play(ctx) {
    const level = Math.min(NEEDED.length, Math.max(1, ctx.stage.params[FACET] ?? 1));
    const needed = NEEDED[level - 1];
    const earthOk = ctx.computed.tags.has('element:earth');
    const climb = ctx.computed.stats.climb ?? 0;

    const stage = new SideStage(ctx, {
      worldW: WORLD_W, groundFrac: 0.88, sky: ['#9fd4ee', '#f3e7c4'], clouds: 3,
      hills: [{ color: '#a8c58d', h: 150, f: 0.2 }, { color: '#85a97e', h: 104, f: 0.3 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.7 : 0.82);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [300, 700, 1700]) stage.put('back', P.tree('#83a877'), x, -26, 0.44);

    stage.place(300);
    await walkFaery(stage, BEAN_X - 110, 1250);

    // Cast beat: earth magic (or the lack of it) decides whether the bean does anything at all.
    await castWand(stage, { x: BEAN_X, y: -8 }, earthOk ? 0x8ed27a : 0xd8d8d8);

    if (!earthOk) {
      // No earth magic: the bean barely stirs, one small leaf and nothing more.
      stage.fx.burst(stage.layers.front, 'leaves', BEAN_X, 0, 1);
      await ctx.tween({ targets: faery, angle: -6, duration: 220, yoyo: true, ease: 'Sine.inOut' });
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Grow beat: the stalk rises out of the ground, leaves and loose soil kicking up as it goes.
    const scaleY = STALK_SCALE[level - 1];
    const stalk = stage.put('back', faeryTravelArt.beanstalk, BEAN_X, 0, 1).setName('faery-beanstalk');
    const stalkX = stalk.scaleX, stalkY = stalk.scaleY;
    stalk.setScale(stalkX, stalkY * 0.04);
    stage.fx.burst(stage.layers.back, 'dust', BEAN_X, 0, 7);
    await along(ctx, 950, (t) => {
      stalk.setScale(stalkX, stalkY * (0.04 + (scaleY - 0.04) * t));
    }, 'Back.easeOut');
    stalk.setScale(stalkX, stalkY * scaleY);
    stage.fx.burst(stage.layers.back, 'leaves', BEAN_X, -40 * scaleY, 6);
    audio.sfx('sparkle', { volume: 0.5 });

    // Top of the grown stalk, where a cloud waits to stand on.
    const topY = -582 * scaleY;
    const cloudY = topY + 6;
    stage.put('back', faeryTravelArt.cloudPlatform, BEAN_X + 4, cloudY, 0.82).setName('faery-beanstalk-cloud');
    const reachUp = cloudY + 26;

    // Climb beat: the challenge isn't growing it, it's getting up what she grew.
    const passed = ctx.result.passed;
    const shortfall = Math.max(0, needed - climb);
    const climbFrac = needed > 0 ? Math.min(0.78, Math.max(0.2, 1 - shortfall / needed)) : 1;
    const reach = passed ? reachUp : reachUp * climbFrac;
    const fromY = faery.y;
    rig.play('walk');
    await along(ctx, passed ? 1500 : 1000, (t) => {
      faery.setY(fromY + (reach - fromY) * t);
      faery.setX(BEAN_X + Math.sin(t * Math.PI * 6) * 7);
    }, 'Sine.easeInOut');

    if (!passed) {
      // Not quite enough climbing help: she slides back down to the grass.
      rig.play('tumble');
      audio.sfx('sad');
      const stalledY = faery.y;
      await along(ctx, 600, (t) => faery.setY(stalledY + (0 - stalledY) * t), 'Sine.easeIn');
      faery.setY(0).setX(BEAN_X);
      rig.play('idle');
      stage.fx.burst(stage.layers.front, 'dust', BEAN_X, 0, 6);
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    rig.play('celebrate');
    successFx(stage, { x: BEAN_X, y: cloudY });
    audio.sfx('sparkle', { volume: 0.55 });
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default beanstalk;
