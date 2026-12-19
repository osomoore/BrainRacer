import { WS_RUN } from '../../config';
import type { ScenarioPlayer } from '../types';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { littleMouse, mouseDoorway, mousePlug, mouseTree } from './kit/mouseDoorArt';
import { castWand, walkFaery } from './kit/wandStage';

const T = WS_RUN.faeryWand.mouseDoor;
const SHRINK = 'mouseDoor.shrink';

const mouseDoor: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'mouseDoor',
  async play(ctx) {
    const level = ctx.stage.params[SHRINK] ?? 1;
    const stage = new SideStage(ctx, {
      worldW: 2050,
      sky: ['#a8d9f3', '#fff0cd'],
      groundFrac: 0.85,
      hills: [
        { color: '#a9ca8d', h: 210, f: 0.18, waves: 2, dy: 42 },
        { color: '#7eae78', h: 152, f: 0.34, waves: 2, seed: 4, dy: 14 },
      ],
      clouds: 4,
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.78 : 0.92);

    stage.add('back', ctx.scene.add.tileSprite(0, -42, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (let x = 80; x < stage.worldW; x += 245) {
      stage.put('back', P.tree(ctx.rng.pick(['#789f70', '#87ad78', '#739e7a'])), x, -20, ctx.rng.range(0.37, 0.62)).setAlpha(0.68);
    }
    for (let x = 95; x < stage.worldW; x += 220) {
      for (let j = 0; j < 2; j++) stage.put('front', P.flower(ctx.rng.pick(['#f4a8bf', '#ffdd8c', '#f2dedb'])), x + ctx.rng.range(-74, 74), ctx.rng.range(38, 83), ctx.rng.range(0.65, 1));
    }
    const treeX = 1280;
    const size = level >= 2 ? 1.05 : 1;
    stage.put('back', mouseTree(), treeX, 0, size);
    const doorway = stage.put('back', mouseDoorway(), treeX, 0, size).setName('faery-doorway').setVisible(false);
    const plug = stage.put('front', mousePlug(size), treeX, 0);
    plug.setName('faery-mouse-door');
    const mouse = stage.put('front', littleMouse(false), treeX - 186, 0, 0.82);
    mouse.setName('faery-mouse-waiting');
    const wave = stage.put('front', littleMouse(true), treeX - 20, -12, 0.82).setVisible(false);
    wave.setName('faery-mouse-wave');
    stage.lead = 0.36;
    stage.place(390);

    await walkFaery(stage, treeX - 390, T.approachMs);
    await ctx.wait(T.reactionMs);
    const hasShrink = ctx.computed.tags.has('shrink');
    await castWand(stage, { x: treeX, y: -100 }, hasShrink ? 0xb78bff : 0xd9ecff);
    if (!ctx.result.passed) {
      // A gentle test tap; the door stays shut and the mouse gives a puzzled look.
      rig.play('idle');
      ctx.audio.sfx('pop', { volume: 0.55 });
      const mx = mouse.x, my = mouse.y, fx = faery.x;
      await along(ctx, T.reactionMs, (t) => {
        const bump = Math.sin(t * Math.PI);
        mouse.setPosition(mx + 15 * bump, my - 12 * bump);
        faery.setX(fx - 24 * bump).setAngle(-5 * bump);
      });
      mouse.setPosition(mx, my);
      faery.setX(fx).setAngle(0);
      ctx.audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Cover the door baked into painted tree variants before the plug shrinks.
    // The interior must already be in place as the plug reveals it.
    doorway.setVisible(true);
    const scale = plug.scaleX;
    await along(ctx, T.shrinkMs, (t) => plug.setScale(scale * (1 - t), scale * (1 - t)), 'Back.easeIn');
    plug.setVisible(false);
    ctx.audio.sfx('sparkle', { volume: 0.58 });
    stage.fx.burst(stage.layers.front, 'sparkle', treeX, -118, 8);
    await along(ctx, T.enterMs, (t) => {
      mouse.setPosition(treeX - 186 + 170 * t, -Math.abs(Math.sin(t * 4 * Math.PI)) * 10);
    });
    mouse.setVisible(false);
    wave.setVisible(true);
    await along(ctx, 440, (t) => wave.setAngle(-7 * Math.sin(t * Math.PI * 2)));
    await ctx.tween({ targets: wave, x: treeX + 12, alpha: 0, duration: 320, ease: 'Sine.easeIn' });
    wave.setVisible(false);
    rig.play('celebrate');
    stage.fx.burst(stage.layers.front, 'sparkle', faery.x + 90, -130, 7);
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default mouseDoor;
