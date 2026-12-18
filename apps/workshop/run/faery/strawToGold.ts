import { faeryMagicArt } from '../../art/faery/lateMagicArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { castWand, walkFaery } from './kit/wandStage';

// Wide enough that the room still fills a full 1920-wide pane (viewW there is 1920; the stage draws
// ground out to worldW + 400, so this needs to clear that with room to spare).
const WORLD_W = 1900;
const WHEEL_X = 680;
const STRAW_X = 480;
const STRAW_SCALE = 1.15;
// Waiting haystack past the wheel: fills what would otherwise be bare floor on a wide pane, and reads
// as "more straw for her to get through" rather than empty set dressing.
const HAY_X = 1420;
const HAY_SCALE = 1.6;

const strawToGold: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'strawToGold',
  async play(ctx) {
    // Facet from content/faery/scenarios.ts: tag('enchant') + atLeast('magic', 7), one level.
    const enchantOk = ctx.computed.tags.has('enchant');
    const passed = ctx.result.passed;

    // Indoor, stationary room: no sky, hills or clouds, just a plain wall and a plank floor to stand on.
    const stage = new SideStage(ctx, {
      worldW: WORLD_W, groundFrac: 0.84, sky: ['#f4e4c4', '#fbf2dd'],
      ground: ['#d7b27a', '#a9794a', '#7a5431'],
      segments: [[-400, WORLD_W + 400]],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    rig.root.setScale(stage.k < 1 ? 0.74 : 0.88);

    const wheel = stage.put('back', faeryMagicArt.spinningWheel, WHEEL_X, 0, 0.94).setName('faery-wheel');
    const straw = stage.put('back', faeryMagicArt.straw, STRAW_X, -4, STRAW_SCALE).setName('faery-straw');
    stage.put('back', P.haystack(), HAY_X, 0, HAY_SCALE).setName('faery-haystack');

    stage.place(220);
    await walkFaery(stage, STRAW_X - 110, 1000);

    // Cast beat: the enchantment (or the lack of it) decides whether the spell takes at all.
    await castWand(stage, { x: STRAW_X, y: -24 }, enchantOk ? 0xbcffbd : 0xd8d8d8);

    // The wheel turns for every try — what matters is whether the straw answers the spell.
    await ctx.tween({ targets: wheel, angle: 10, duration: 160, yoyo: true, ease: 'Sine.easeInOut' });
    audio.sfx('step', { volume: 0.35 });

    if (!enchantOk) {
      // Wrong spell: the wheel turns on empty air, and the straw never even twitches.
      stage.fx.burst(stage.layers.front, 'dust', STRAW_X, -10, 4);
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Enchant beat: the right spell catches — a few strands glint gold right on top of the straw.
    const glint = stage.put('front', faeryMagicArt.gold, STRAW_X, -4, STRAW_SCALE).setName('faery-glint').setAlpha(0);
    stage.fx.burst(stage.layers.front, 'sparkle', STRAW_X, -20, 10);
    audio.sfx('sparkle', { volume: 0.55 });
    await along(ctx, 420, (t) => glint.setAlpha(Math.min(0.85, t * 1.3)), 'Sine.easeOut');

    if (!passed) {
      // She has the right idea and not enough magic behind it: the glow gutters and fades back to plain straw.
      await ctx.wait(260);
      await along(ctx, 560, (t) => glint.setAlpha(0.85 * (1 - t)), 'Sine.easeIn');
      glint.destroy();
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Pass: full power behind the spell — the whole pile turns to gold.
    straw.setVisible(false);
    await along(ctx, 380, (t) => glint.setAlpha(0.85 + 0.15 * t), 'Sine.easeOut');
    stage.fx.burst(stage.layers.front, 'sparkle', STRAW_X, -40, 14);
    audio.sfx('sparkle', { volume: 0.7 });
    rig.play('celebrate');
    await ctx.wait(WS_RUN.winHoldMs);
  },
};

export default strawToGold;
