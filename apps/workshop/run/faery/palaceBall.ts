import { WS_RUN } from '../../config';
import type { Check } from '../../core/types';
import { checkOptions } from '../../logic/namedFixes';
import { allPass } from '../../logic/stats';
import { along } from '../common/fx';
import { facetPlays, orderPlays, playsUntilGag } from '../common/plan';
import { SideStage } from '../common/side';
import type { ScenarioPlayer, StageContext } from '../types';
import { palaceGate, palaceGuest, palaceHall, slipperDisplay } from './kit/palaceArt';
import { danceLight, danceRug, palaceClock, palaceShutter } from './kit/palaceCues';
import { walkFaery } from './kit/wandStage';

const T = WS_RUN.palaceBall;
const ARRIVE = 'palaceBall.arrive';
const STYLE = 'palaceBall.style';
const SLIPPER = 'palaceBall.slipper';
const GATE_X = 1050;
const DANCE_X = 1470;
const SLIPPER_X = 1790;

function fliesToPalace(ctx: StageContext): boolean {
  const checks: Check[] = ctx.stage.requirements.filter((req) => req.facet === ARRIVE).flatMap((req) => req.checks);
  return checkOptions(checks).some((choice) =>
    choice.some((check) => check.kind === 'statMin' && check.stat === 'fly') && allPass(choice, ctx.computed));
}

async function arrive(stage: SideStage, fail: boolean): Promise<void> {
  const { ctx, car } = stage;
  const gate = stage.put('back', palaceGate(), GATE_X, 0).setName('faery-palace-gate');
  const setTime = palaceClock(stage, GATE_X, -508);
  const fly = !fail && fliesToPalace(ctx);
  ctx.rig.play(fly ? 'flap' : fail ? 'walk' : 'run');
  ctx.audio.sfx(fly ? 'flap' : 'step', { volume: 0.64 });
  const start = car.x;
  const end = fail ? GATE_X - 252 : GATE_X + 172;
  await along(ctx, fail ? T.lateMs : T.hurryMs, (t) => {
    const progress = fail ? t * t * (3 - 2 * t) : t;
    car.setPosition(start + (end - start) * progress, fly ? -250 * Math.sin(Math.PI * t) : 0);
    setTime((fail ? 1 : 0.87) * t);
  });
  car.setPosition(end, 0);
  ctx.rig.play('idle');
  if (fail) {
    gate.setTint(0xa9a0bd);
    const shutter = stage.put('front', palaceShutter(), GATE_X, -344).setAlpha(0);
    await ctx.tween({ targets: shutter, alpha: 1, duration: T.lightMs, ease: 'Sine.easeOut' });
    ctx.audio.sfx('thud', { volume: 0.35, rate: 0.8 });
    await ctx.wait(T.lateHoldMs);
  } else {
    stage.fx.burst(stage.layers.mid, 'sparkle', end, -100, 7);
    ctx.audio.sfx('sparkle', { volume: 0.5 });
  }
}

async function dance(stage: SideStage, level: number, fail: boolean): Promise<void> {
  const { ctx, car, scene } = stage;
  stage.put('back', danceRug(), DANCE_X, 0);
  const light = stage.put('back', danceLight(), DANCE_X, 0).setName('faery-palace-spotlight').setVisible(false);
  const guests = stage.add('back', scene.add.container(DANCE_X, 0)).setName('faery-palace-guests');
  const applause = [-350, 295, 490].map((x, i) => {
    const y = i % 2 ? -39 : -82;
    const person = stage.put('back', palaceGuest(false), x, y, 0.83);
    const clap = stage.put('back', palaceGuest(true), x, y, 0.83).setVisible(false);
    person.setFlipX(x > 0);
    clap.setFlipX(x > 0);
    if (i === 1) { person.setTint(0xffcda8); clap.setTint(0xffcda8); }
    if (i === 2) { person.setTint(0xc7d4ff); clap.setTint(0xc7d4ff); }
    guests.add([person, clap]);
    return { person, clap, y };
  });
  await walkFaery(stage, DANCE_X, T.approachMs);
  const scale = car.scaleX;
  if (fail) {
    // The ball is still welcoming. A shy curtsey ends the attempt.
    await along(ctx, T.curtseyMs, (t) => {
      const dip = Math.sin(Math.PI * t);
      car.setAngle(8 * dip).setScale(scale, scale * (1 - 0.07 * dip));
    }, 'Sine.easeInOut');
    car.setAngle(0).setScale(scale);
    return;
  }
  light.setVisible(true).setAlpha(0);
  await ctx.tween({ targets: light, alpha: 0.92, duration: T.lightMs, ease: 'Sine.easeOut' });
  ctx.audio.sfx('cheer', { volume: 0.56 });
  stage.fx.burst(stage.layers.front, 'sparkle', DANCE_X, -162, 6 + 3 * level);
  await along(ctx, T.danceMs, (t) => {
    const turn = t * Math.PI * 4;
    const facing = Math.cos(turn);
    const bob = Math.sin(turn);
    car.setScale(scale * Math.sign(facing) * Math.max(0.22, Math.abs(facing)), scale);
    car.setPosition(DANCE_X + 44 * bob, -20 * Math.abs(bob)).setAngle(5 * bob);
    applause.forEach(({ person, clap, y }, i) => {
      const on = (Math.floor(t * 11) + i) % 2 === 0;
      person.setVisible(!on);
      clap.setVisible(on).setY(y - 8 * Math.abs(bob));
    });
  }, 'Sine.easeInOut');
  car.setPosition(DANCE_X, 0).setScale(scale).setAngle(0);
  applause.forEach(({ person, clap }) => { person.setVisible(true); clap.setVisible(false); });
}

async function fitSlipper(stage: SideStage, fail: boolean): Promise<void> {
  const { ctx, car } = stage;
  const display = stage.put('front', slipperDisplay(), SLIPPER_X + 164, 0).setName('faery-palace-slipper');
  await walkFaery(stage, SLIPPER_X, T.approachMs);
  const y = car.y;
  await along(ctx, T.fittingMs, (t) => {
    const lift = Math.sin(t * Math.PI);
    car.setY(y - 21 * lift).setAngle(-7 * lift);
  }, 'Sine.easeInOut');
  car.setY(y).setAngle(0);
  if (fail) {
    ctx.audio.sfx('boing', { volume: 0.28 });
    return;
  }
  ctx.audio.sfx('sparkle', { volume: 0.7 });
  stage.fx.burst(stage.layers.front, 'sparkle', car.x + 25, -21, 10);
  stage.fx.burst(stage.layers.front, 'sparkle', display.x, -150, 7);
  ctx.rig.play('celebrate');
}

const palaceBall: ScenarioPlayer = {
  workshop: 'faery',
  scenario: 'palaceBall',
  async play(ctx) {
    const tested = playsUntilGag(facetPlays(ctx.stage, ctx.result, ctx.requirements));
    const cues = playsUntilGag(orderPlays(tested, [ARRIVE, STYLE, SLIPPER]));
    const stage = new SideStage(ctx, {
      worldW: 2700,
      sky: ['#302747', '#6b536e'],
      groundFrac: 0.76,
      segments: [],
    });
    palaceHall(stage);
    stage.fx.seed(ctx.rng);
    stage.lead = 0.43;
    stage.car.setScale(stage.k < 1 ? 0.94 : 0.79);
    stage.place(cues[0]?.facet === ARRIVE ? 305 : cues[0]?.facet === SLIPPER ? 1270 : 880);

    for (const { facet, level, gag } of cues) {
      if (facet === ARRIVE) await arrive(stage, gag);
      if (facet === STYLE) await dance(stage, level, gag);
      if (facet === SLIPPER) await fitSlipper(stage, gag);
      if (gag) {
        ctx.audio.sfx('sad', { volume: 0.42 });
        await ctx.wait(WS_RUN.failHoldMs);
        return;
      }
    }
    await ctx.wait(WS_RUN.winHoldMs);
    ctx.rig.play('idle');
  },
};

export default palaceBall;
