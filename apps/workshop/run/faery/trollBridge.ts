import { successAnchor, successFx } from './kit/successFx';
import { playSongCue } from '../../audio/songCues';
import { faeryTravelArt, trollAside } from '../../art/faery/lateTravelArt';
import { stepTrollAside } from '../../art/faery/trollMotion';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { walkFaery } from './kit/wandStage';

const TROLL_X = 950;
const BRIDGE_X = 1150;

const trollBridge: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'trollBridge',
  async play(ctx) {
    const stage = new SideStage(ctx, {
      worldW: 1850, sky: ['#bcdcee', '#eef2da'], clouds: 2,
      hills: [{ color: '#9db98b', h: 170, f: 0.22 }, { color: '#7fa077', h: 122, f: 0.3, seed: 4 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.78 : 0.92);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [200, 520, 1600]) stage.put('back', P.tree('#7fa673'), x, -26, 0.46);
    stage.put('back', faeryTravelArt.bridge, BRIDGE_X, 6, 0.86).setName('faery-bridge');
    const troll = stage.put('front', faeryTravelArt.troll, TROLL_X, 4, 0.9).setName('faery-troll');

    stage.place(260);
    await walkFaery(stage, TROLL_X - 140, 1250);

    const song = ctx.computed.stats.song ?? 0;
    // She plays whichever skill she actually brought: a working song wins out over quiet feet
    // when she happens to have both on hand.
    const broughtSong = ctx.computed.tags.has('song:working');
    const singRoute = broughtSong && song >= 5;

    if (!ctx.result.passed) {
      // Either way the troll wakes: a snapped twig under careless feet, or a song that is more
      // racket than tune. He is grumpy, never menacing - a shoo, not a lunge.
      rig.play(broughtSong ? 'sing' : 'walk');
      if (broughtSong) {
        const mouth = rig.anchor('mouth');
        stage.fx.burst(stage.layers.front, 'notes', faery.x + mouth.x * faery.scaleX, faery.y + mouth.y * faery.scaleY, 5);
        playSongCue(audio, ctx.model.song ?? '');
      } else {
        audio.sfx('step', { volume: 0.4 });
        stage.fx.burst(stage.layers.front, 'dust', faery.x + 20, -70, 6);
      }
      await ctx.tween({ targets: troll, angle: -6, duration: 160, yoyo: true, repeat: 1, ease: 'Sine.inOut' });
      audio.sfx('sad');
      // He plants himself square in the path; she backs off with a comic stumble, nothing worse.
      rig.play('tumble');
      const fromX = faery.x;
      await along(ctx, 560, (t) => {
        faery.setPosition(fromX - 190 * t, -Math.abs(Math.sin(t * Math.PI * 2)) * 18 * (1 - t));
        faery.setAngle(-18 * t);
      }, 'Sine.easeOut');
      faery.setAngle(0).setY(0);
      rig.play('idle');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    if (singRoute) {
      // A working song wins him over: he listens, charmed, instead of catching her tiptoeing by.
      rig.play('sing');
      const mouth = rig.anchor('mouth');
      stage.fx.burst(stage.layers.front, 'notes', faery.x + mouth.x * faery.scaleX, faery.y + mouth.y * faery.scaleY, 5);
      playSongCue(audio, ctx.model.song ?? '');
      await ctx.wait(500);
    } else {
      // Quiet feet: she creeps the last stretch while he dozes on, none the wiser.
      rig.play('walk');
      audio.sfx('step', { volume: 0.3 });
      stage.fx.burst(stage.layers.front, 'dust', faery.x - 10, -16, 4);
      await ctx.wait(420);
      rig.play('idle');
    }

    // Either way he is satisfied: swap to the aside pose and let him shuffle clear of the bridge
    // while she walks past behind him.
    const clearTroll = stage.put('front', trollAside, TROLL_X, 4, 0.9).setName('faery-troll-aside');
    troll.destroy();
    stepTrollAside(clearTroll, 170, false);
    stage.fx.burst(stage.layers.front, 'dust', TROLL_X - 40, -6, 4);
    await ctx.wait(500);

    await walkFaery(stage, BRIDGE_X + 300, 1400);
    rig.play(singRoute ? 'singCelebrate' : 'celebrate');
    if (singRoute) successAnchor(stage, rig, 'mouth', 'notes');
    else {
      successFx(stage, { x: TROLL_X, y: -110 });
      audio.sfx('sparkle', { volume: 0.55 });
    }
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default trollBridge;
