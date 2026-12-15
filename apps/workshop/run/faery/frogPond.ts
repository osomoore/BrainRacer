import { faeryBuddyArt } from '../../art/faery/buddyArt';
import { frogHop } from '../../art/faery/buddyMotion';
import { faeryPondArt } from '../../art/faery/pondArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { castWand, walkFaery } from './kit/wandStage';

const frogPond: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'frogPond',
  async play(ctx) {
    const shore = 760;
    const frogX = 1130;
    const stage = new SideStage(ctx, {
      worldW: 2190, groundFrac: 0.76, sky: ['#b5e0ee', '#f6efc8'], clouds: 3,
      hills: [{ color: '#aeca93', h: 185, f: 0.21 }, { color: '#83ad84', h: 135, f: 0.29 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig } = ctx;
    rig.root.setScale(stage.k < 1 ? 0.78 : 0.92);
    stage.add('back', ctx.scene.add.tileSprite(0, -40, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    stage.add('back', ctx.scene.add.ellipse(1140, 66, 860, 182, 0x3b889b)).setName('faery-pond');
    stage.add('back', ctx.scene.add.ellipse(1140, 57, 831, 148, 0x7fc2c8));
    for (const x of [195, 455, 1560, 1860]) stage.put('back', P.tree('#81ad77'), x, -26, 0.48);
    for (const [x, y, scale] of [[800, 38, 0.66], [916, 25, 0.78], [1340, 44, 0.73], [1454, 57, 0.68]]) {
      stage.put('back', faeryPondArt.steppingStone, x, y, scale);
    }
    stage.put('back', faeryPondArt.lilyPad, frogX, 40, 1.08).setName('faery-frog-lily-pad');
    stage.put('back', faeryPondArt.lilyPad, 1280, 78, 0.77).setFlipX(true);
    stage.put('front', faeryPondArt.waterLily, 1280, 59, 0.78);
    stage.put('front', faeryPondArt.cattails, 1460, 115, 0.82);
    stage.put('back', faeryPondArt.cattails, 854, 8, 0.53).setFlipX(true);
    const frog = stage.put('front', faeryBuddyArt.frog, frogX, 25, 0.86).setName('faery-pond-frog');

    stage.place(320);
    await walkFaery(stage, shore - 88, 1240);
    const cast = ctx.computed.tags.has('disenchant');
    if (cast || !ctx.result.passed) await castWand(stage, { x: frogX, y: -32 }, cast ? 0xbcffbd : 0xd1eaff);
    if (!ctx.result.passed) {
      await ctx.tween({ targets: frog, angle: -7, duration: 180, yoyo: true, ease: 'Sine.inOut' });
      ctx.audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    if (!cast) {
      const swimmer = rig.root;
      const from = swimmer.x;
      rig.play('flap');
      await along(ctx, 1420, (t) => {
        swimmer.setPosition(from + (1490 - from) * t, 21 * Math.sin(Math.PI * t));
      }, 'Sine.easeInOut');
    }
    await along(ctx, 640, frogHop(frog, 62, 90));
    stage.fx.burst(stage.layers.front, 'splash', frog.x, frog.y + 18, 6);
    frog.setVisible(false);
    ctx.audio.sfx('splash', { volume: 0.44 });
    rig.play('celebrate');
    await ctx.wait(WS_RUN.winHoldMs);
  },
};

export default frogPond;
