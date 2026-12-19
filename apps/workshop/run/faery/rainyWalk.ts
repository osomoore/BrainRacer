import { successFx } from './kit/successFx';
import { rainShelter } from '../../art/faery/rainShelter';
import { WS_RUN } from '../../config';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer, StageContext } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { ambientRain, rainPuddle } from './kit/rainyWalkArt';
import { walkFaery } from './kit/wandStage';

/** Facet of the first failing requirement ('rainyWalk.warm' / 'rainyWalk.dry'), if this stage failed. */
function failedFacet(ctx: StageContext): string | undefined {
  if (!ctx.result.firstFail) return undefined;
  return ctx.stage.requirements.find((r) => r.id === ctx.result.firstFail)?.facet;
}

const rainyWalk: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'rainyWalk',
  async play(ctx) {
    const shelterX = 1540;
    const stage = new SideStage(ctx, {
      worldW: 1980, groundFrac: 0.74, sky: ['#7e95ac', '#cdd8d3'], clouds: 2,
      hills: [{ color: '#93ac9c', h: 160, f: 0.2 }, { color: '#6f9280', h: 112, f: 0.3 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig } = ctx;
    rig.root.setScale(stage.k < 1 ? 0.78 : 0.92);

    stage.add('back', ctx.scene.add.tileSprite(0, -40, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0))
      .setTint(0xc3cfd1);
    const puddleTex = rainPuddle(ctx.scene);
    for (const x of [340, 720, 1120, 1860]) {
      stage.add('back', ctx.scene.add.image(x, stage.groundAt(x) + 14, puddleTex).setScale(ctx.rng.range(0.6, 0.95)));
    }
    for (const x of [110, 470, 890, 1310, 1800]) {
      stage.put('back', P.tree(ctx.rng.pick(['#7fa087', '#6f9178', '#89aa8f'])), x, -24, ctx.rng.range(0.32, 0.46));
    }
    stage.put('back', rainShelter, shelterX, -10, 1.28).setName('faery-rain-shelter');

    const rain = ambientRain(stage, ctx.rng.fork(1));
    stage.place(260);
    await walkFaery(stage, shelterX - 190, 2500);

    if (!ctx.result.passed) {
      const cold = failedFacet(ctx) === 'rainyWalk.warm';
      const warmth = ctx.computed.stats.warmth ?? 0;
      if (cold) {
        // Shivering: a quick, cold-looking wobble with a burst of frosty sparkle overhead.
        const shivers = warmth <= 1 ? 7 : 4;
        rig.play('idle');
        stage.fx.burst(stage.layers.front, 'sparkle', stage.car.x, stage.car.y - 70, 5, {
          tint: 0xcfeeff, speed: { min: 30, max: 80 }, lifespan: 700,
        });
        await ctx.tween({
          targets: rig.root, angle: -4, duration: 100, yoyo: true, repeat: shivers, ease: 'Sine.easeInOut',
        });
      } else {
        // Soaked: a heavy splash and a soggy droop.
        rig.play('idle');
        stage.fx.burst(stage.layers.front, 'splash', stage.car.x, stage.car.y - 6, 10);
        await stage.squash(1.12, 0.84, 240);
      }
      ctx.audio.sfx('sad');
      rain.stop();
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    await walkFaery(stage, shelterX + 4, 450);
    rain.stop();
    const sheltered = ctx.computed.tags.has('umbrella');
    rig.play(sheltered ? 'happy' : 'celebrate');
    successFx(stage, { x: shelterX, y: -120 });
    ctx.audio.sfx('sparkle');
    ctx.audio.sfx('cheer', { volume: 0.6 });
    await ctx.wait(WS_RUN.winHoldMs);
  },
};

export default rainyWalk;
