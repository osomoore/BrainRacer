import { faeryMagicArt } from '../../art/faery/lateMagicArt';
import { faeryNewCast } from '../../art/faery/newCastArt';
import { WS_RUN } from '../../config';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';
import type { ScenarioPlayer } from '../types';
import { MEADOW_DEPTH, meadowPath } from './kit/hedgeArt';
import { castWand, walkFaery } from './kit/wandStage';

const WORLD_W = 1900;
const COACH_X = 1260;
// Final size the pumpkin swells to once it becomes a coach.
const COACH_SCALE = 0.92;
const PUMPKIN_SCALE = 0.86;

const pumpkinCoach: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'pumpkinCoach',
  async play(ctx) {
    // Facet from content/faery/scenarios.ts: tag('enlarge') + atLeast('carry', 5), one level.
    const enlargeOk = ctx.computed.tags.has('enlarge');
    const passed = ctx.result.passed;

    const stage = new SideStage(ctx, {
      worldW: WORLD_W, groundFrac: 0.86, sky: ['#f6d9a0', '#fbead0'], clouds: 2,
      hills: [{ color: '#c2a876', h: 120, f: 0.22 }, { color: '#a98a5c', h: 80, f: 0.32 }],
      segments: [],
    });
    stage.fx.seed(ctx.rng);
    const { rig, audio } = ctx;
    const faery = rig.root;
    faery.setScale(stage.k < 1 ? 0.72 : 0.84);
    stage.add('back', ctx.scene.add.tileSprite(0, -36, stage.worldW, MEADOW_DEPTH, meadowPath(ctx.scene)).setOrigin(0));
    for (const x of [260, 1700]) stage.put('back', P.tree('#9fae6a'), x, -26, 0.46);

    const pumpkin = stage.put('back', faeryMagicArt.pumpkin, COACH_X, 0, PUMPKIN_SCALE).setName('faery-pumpkin');

    stage.place(300);
    await walkFaery(stage, COACH_X - 140, 1200);

    // Cast beat: the enlarging spell (or the lack of it) decides whether the pumpkin does anything at all.
    await castWand(stage, { x: COACH_X, y: -40 }, enlargeOk ? 0xffb347 : 0xd8d8d8);

    if (!enlargeOk) {
      // Wrong spell: the pumpkin barely stirs, grows an inch, and sags right back to itself.
      stage.fx.burst(stage.layers.front, 'dust', COACH_X, -10, 4);
      await ctx.tween({ targets: pumpkin, scaleY: pumpkin.scaleY * 1.08, duration: 220, yoyo: true, ease: 'Sine.inOut' });
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Grow beat: a warm golden spiral makes the pumpkin-to-coach change read as a clear magic transformation.
    const coach = stage.put('back', faeryMagicArt.coach, COACH_X, 0, 1).setName('faery-coach');
    const coachBaseX = coach.scaleX, coachBaseY = coach.scaleY;
    coach.setScale(coachBaseX * 0.05, coachBaseY * 0.05);
    const magic = stage.fx.stream(stage.layers.front, 'pixieDust', null, COACH_X, -24, 42, {
      tint: [0xffd34e, 0xfff1a8, 0xffa8e8], scale: { start: 1.15, end: 0.15 },
    });
    stage.fx.burst(stage.layers.front, 'sparkle', COACH_X, -35, 12, {
      speed: { min: 55, max: 145 }, angle: { min: 205, max: 335 }, lifespan: 1000,
      scale: { start: 0.95, end: 0.1 }, tint: [0xffd34e, 0xfff1a8, 0xffa8e8], gravityY: -8,
    });
    await along(ctx, 950, (t) => {
      const s = 0.05 + (COACH_SCALE - 0.05) * t;
      coach.setScale(coachBaseX * s, coachBaseY * s);
      pumpkin.setAlpha(1 - t);
      coach.setY(-Math.sin(t * Math.PI) * 32);
    }, 'Back.easeOut');
    magic.stop();
    coach.setScale(coachBaseX * COACH_SCALE, coachBaseY * COACH_SCALE).setY(0);
    pumpkin.setVisible(false);
    stage.fx.burst(stage.layers.front, 'sparkle', COACH_X, -90 * COACH_SCALE, 16, {
      speed: { min: 80, max: 230 }, angle: { min: 195, max: 345 }, lifespan: 1150,
      scale: { start: 1.3, end: 0.12 }, tint: [0xffd34e, 0xfff1a8, 0xffa8e8], gravityY: -12,
    });
    audio.sfx('sparkle', { volume: 0.55 });

    if (!passed) {
      // A fine-looking coach, but not sturdy enough: she steps up, it sags and a wheel splays, and she steps back off.
      rig.play('walk');
      const approachFrom = faery.x;
      await along(ctx, 450, (t) => faery.setX(approachFrom + 70 * t), 'Sine.easeOut');
      rig.play('idle');
      await along(ctx, 420, (t) => {
        coach.setAngle(7 * t);
        coach.setScale(coachBaseX * COACH_SCALE * (1 + 0.1 * t), coachBaseY * COACH_SCALE * (1 - 0.2 * t));
      }, 'Sine.easeIn');
      stage.fx.burst(stage.layers.front, 'dust', COACH_X, 0, 6);
      rig.play('walk');
      const sagFrom = faery.x;
      await along(ctx, 350, (t) => faery.setX(sagFrom - 70 * t), 'Sine.easeOut');
      rig.play('idle');
      // Poof: the flimsy coach gives way and it is a pumpkin again. Nothing breaks, it just un-grows.
      stage.fx.burst(stage.layers.front, 'dust', COACH_X, -10, 5);
      coach.setVisible(false);
      pumpkin.setVisible(true).setAlpha(1);
      audio.sfx('sad');
      await ctx.wait(WS_RUN.failHoldMs);
      return;
    }

    // Hitch beat: sturdy enough to carry her, so the pony hitches up and the team sets off down the road.
    const ponyX = COACH_X + 230;
    const pony = stage.put('back', faeryNewCast.pony, ponyX, 0, 0.82).setName('faery-pony');
    const hitch = stage.put('back', faeryNewCast.hitch, COACH_X + 145, -78, 0.88).setName('faery-hitch');
    rig.play('celebrate');
    stage.fx.burst(stage.layers.front, 'sparkle', faery.x, faery.y - 20, 9);
    audio.sfx('sparkle', { volume: 0.55 });
    await ctx.wait(500);

    // Ride off: camera holds still while the whole team pulls away down the road.
    stage.follow = null;
    rig.play('walk');
    const movers = [coach, pony, hitch, faery];
    const starts = movers.map((m) => m.x);
    await along(ctx, 1300, (t) => {
      movers.forEach((m, i) => m.setX(starts[i] + 900 * t));
    }, 'Quad.easeIn');
    await ctx.wait(WS_RUN.winHoldMs);
  },
};

export default pumpkinCoach;
