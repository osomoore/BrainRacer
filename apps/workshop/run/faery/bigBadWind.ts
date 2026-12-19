import { successFx } from './kit/successFx';
import { faeryWindArt } from '../../art/faery/lateWindArt';
import { WS_FAERY_FX, WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { castWand, walkFaery } from './kit/wandStage';

const CALM = 'bigBadWind.calm';
const CAST_X = 1180;

const bigBadWind: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'bigBadWind',
  async play(ctx) {
    const level = ctx.stage.params[CALM] ?? 1;
    const stage = new SideStage(ctx, {
      worldW: 2100, groundFrac: 0.78, sky: ['#9fc6dd', '#e9eef0'], clouds: 2,
      hills: [{ color: '#9db98b', h: 176, f: 0.22 }, { color: '#7fa077', h: 128, f: 0.31 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.78 : 0.92);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [240, 620, 1680]) stage.put('back', P.tree('#7fa673'), x, -26, 0.46);

    // The gale itself: a cloud that puffs from the left, grass laid flat, a ribbon streaming downwind.
    const cloud = stage.put('back', faeryWindArt.windCloud, 420, -330, level > 1 ? 1.05 : 0.86);
    const ribbon = stage.put('front', faeryWindArt.windRibbon, 980, -180, 0.92);
    const grass = [340, 700, 1040, 1380, 1720].map((x, i) =>
      stage.put('front', faeryWindArt.windGrass, x, 10, 0.72 + (i % 2) * 0.1));

    const gust = ctx.scene.tweens.add({
      targets: [...grass, ribbon], angle: 13, duration: 540, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });
    ctx.scene.tweens.add({ targets: cloud, x: cloud.x + 40, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const blow = stage.fx.stream(stage.layers.front, 'leaves', null, 300, -140, 150,
      { speedX: { min: 220, max: 420 }, angle: { min: -14, max: 14 } });

    stage.place(300);
    await walkFaery(stage, CAST_X - 180, 1150);

    const hasWind = ctx.computed.tags.has('element:wind');
    const firm = ctx.result.passed;
    if (hasWind) await castWand(stage, { x: cloud.x + 60, y: -300 }, 0xbdf0c8);

    if (!firm) {
      if (!hasWind) {
        // No wind magic at all: the spell never lands and the gale just keeps on blowing.
        await castWand(stage, { x: cloud.x + 60, y: -300 }, 0xd6dde4);
        await ctx.tween({ targets: cloud, angle: -5, duration: 220, yoyo: true, repeat: 1, ease: 'Sine.inOut' });
      }
      // Every failed gust pushes her gently backward, regardless of equipped magic.
      rig.play('run');
      const fromX = faery.x;
      await along(ctx, WS_FAERY_FX.windPushMs, (t) => {
        faery.setPosition(fromX - WS_FAERY_FX.windPushDistance * t, -Math.abs(Math.sin(t * Math.PI * 2)) * 8 * (1 - t));
        faery.setAngle(-8 * t);
      }, 'Sine.easeOut');
      faery.setAngle(0).setY(0);
      rig.play('idle');
      stage.fx.burst(stage.layers.front, 'leaves', faery.x + 60, -90, 7);
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      gust.remove();
      blow.stop();
      return;
    }

    // The gale settles: the cloud drifts off, the grass stands back up, the leaves stop flying.
    blow.stop();
    gust.remove();
    await ctx.tween({ targets: cloud, x: cloud.x - 320, alpha: 0.15, duration: 760, ease: 'Sine.easeIn' });
    await ctx.tween({ targets: [...grass, ribbon], angle: 0, duration: 420, ease: 'Sine.easeOut' });
    successFx(stage, { x: ribbon.x, y: ribbon.y });
    audio.sfx('sparkle', { volume: 0.5 });
    rig.play('celebrate');
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default bigBadWind;
