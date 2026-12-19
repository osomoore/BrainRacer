import { successAnchor } from './kit/successFx';
import { playSongCue } from '../../audio/songCues';
import { cottageInterior, faeryPiperArt } from '../../art/faery/piperArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { walkFaery } from './kit/wandStage';

const FACET = 'piedPiper.tune';
// Facet levels from content/faery/stories.ts: atLeast('song', 4 | 6).
const NEEDED = [4, 6] as const;
const MICE_MAX = 6;
const DOORS = [700, 1080, 1460] as const;
const PLAY_X = 1120;
const END_X = 2000;

const piedPiper: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'piedPiper',
  async play(ctx) {
    const level = Math.max(1, Math.min(NEEDED.length, ctx.stage.params[FACET] ?? 1));
    const needed = NEEDED[level - 1];
    const song = ctx.computed.stats.song ?? 0;
    const stage = new SideStage(ctx, {
      worldW: END_X + 260, sky: ['#cfe6f1', '#f4ead0'], clouds: 2,
      hills: [{ color: '#a9c28c', h: 150, f: 0.22 }, { color: '#89a976', h: 104, f: 0.3, seed: 3 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.78 : 0.92);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [360, 940, 1660, 1980]) {
      stage.put('back', faeryPiperArt.cobbledEdge, x, 20 + ctx.rng.int(-4, 4), 0.72 + ctx.rng.range(-0.06, 0.06));
    }
    for (const x of [160, 1820]) stage.put('back', P.tree('#7fa673'), x, -24, 0.44);

    // Each cottage gets a dark backing first, so the painted doorway's cut-out reads as a real peek
    // instead of a flat hole in the wall.
    const mice = DOORS.flatMap((x, i) => {
      stage.put('back', cottageInterior, x, -10, 0.82);
      stage.put('back', faeryPiperArt.cottageDoor, x, -10, 0.82).setName(`faery-piper-door-${i}`);
      const spread = [x - 46, x + 40] as const;
      return spread.map((mx, j) =>
        stage.put('front', faeryPiperArt.walkingMouse, mx, 30, 0.5).setName(`faery-piper-mouse-${i}-${j}`).setFlipX(j === 0));
    });

    stage.place(260);
    await walkFaery(stage, PLAY_X, 1300);

    // She plays, whichever flavour of tune she brought: a little chime of notes from her mouth either way.
    rig.play('sing');
    const mouth = rig.anchor('mouth');
    stage.fx.burst(stage.layers.front, 'notes', faery.x + mouth.x * faery.scaleX, faery.y + mouth.y * faery.scaleY, 5);
    playSongCue(audio, ctx.model.song ?? '');
    await ctx.wait(420);

    if (!ctx.result.passed) {
      // The tune is too thin: at most a couple of ears twitch toward the sound, nobody actually gets up.
      // Comic indifference only - no mouse is harmed or driven off, they just stay put.
      const twitchers = mice.slice(0, song > 0 ? 2 : 1);
      for (const mouse of twitchers) {
        await ctx.tween({ targets: mouse, angle: 10, duration: 180, yoyo: true, ease: 'Sine.inOut' });
      }
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // A working tune: the further over the threshold it is, the more of the lane's mice fall in line.
    const followCount = Math.max(3, Math.min(MICE_MAX, 3 + Math.round(song - needed)));
    const followers = mice.slice(0, followCount);
    const spacing = 46;
    for (let i = 0; i < followers.length; i++) {
      const mouse = followers[i];
      const fromX = mouse.x, fromY = mouse.y;
      const slotX = faery.x - spacing * (i + 1);
      mouse.setFlipX(false);
      // A quick hop out of the doorway and into the growing line behind her.
      await along(ctx, 260, (t) => {
        mouse.setPosition(fromX + (slotX - fromX) * t, fromY + (0 - fromY) * t - Math.abs(Math.sin(t * Math.PI)) * 10);
      }, 'Sine.easeOut');
      mouse.setPosition(slotX, 0);
      audio.sfx('step', { volume: 0.22 });
    }

    // The whole line walks out of the village together, the mice keeping station just behind her tail.
    await Promise.all([
      walkFaery(stage, END_X, 1500),
      ...followers.map((mouse, i) => ctx.tween({
        targets: mouse, x: END_X - spacing * (i + 1), duration: 1500, ease: 'Sine.easeInOut',
      })),
    ]);

    rig.play('singCelebrate');
    successAnchor(stage, rig, 'mouth', 'notes');
    await ctx.wait(WS_RUN.winHoldMs);
    rig.play('idle');
  },
};

export default piedPiper;
