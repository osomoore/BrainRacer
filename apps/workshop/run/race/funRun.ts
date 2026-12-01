import { WS_RUN } from '../../config';
import type { StageContext } from '../types';
import { hopLift } from '../common/choreography';
import { along } from '../common/fx';
import { P } from '../common/props';
import { SideStage } from '../common/side';

/** A short, always-happy first drive for a new Race Shop build. */
export default async function playRaceFunRun(ctx: StageContext): Promise<void> {
  const timing = WS_RUN.funRun;
  const bumpXs = [420, 570, 720];
  const stage = new SideStage(ctx, {
    worldW: 2200,
    clouds: 4,
    sun: true,
    hills: [
      { color: '#b5e5aa', h: 245, f: 0.2 },
      { color: '#80cd83', h: 150, f: 0.4, seed: 4 },
    ],
    terrain: (x) => -bumpXs.reduce((height, center) => {
      const offset = Math.min(1, Math.abs(x - center) / 80);
      return height + 22 * (1 + Math.cos(offset * Math.PI));
    }, 0),
  });
  stage.fx.seed(ctx.rng);

  for (const [i, x] of [180, 520, 1220, 1920].entries()) {
    stage.put('back', P.bush(), x, undefined, i % 2 ? 0.9 : 1.1);
  }

  const rampX = 870;
  const rampW = 190;
  const rampH = 62;
  const lip = rampX + rampW;
  const landX = lip + 210;
  const rampAngle = Math.atan2(rampH, rampW);
  stage.put('back', P.ramp(rampW, rampH), rampX, 0);

  const finishX = 1550;
  const arch = stage.put('back', P.checker(), finishX);
  arch.setScale(arch.scaleX * 3.3, arch.scaleY * 3.1);
  stage.put('back', P.flag('#ff8f5c'), finishX - 240, 0, 1.25);
  stage.put('back', P.flag('#62b858'), finishX + 240, 0, 1.25);

  stage.place(-180);
  await ctx.wait(0);
  ctx.audio.sfx('engineRev', { volume: 0.48 });
  await stage.driveTo(300, timing.enterMs, 'Sine.easeOut');
  await stage.driveTo(rampX, timing.bumpsMs, 'Linear');

  await along(ctx, timing.rampMs, (t) => {
    stage.car.setPosition(rampX + rampW * t, -rampH * t).setRotation(-rampAngle * Math.min(1, t * 4));
  });
  ctx.audio.sfx('whoosh', { volume: 0.55 });
  await along(ctx, timing.hopMs, (t) => {
    stage.car.setPosition(lip + (landX - lip) * t, -rampH * (1 - t) - hopLift(t, 78));
    stage.car.rotation = -rampAngle * (1 - t);
  });
  ctx.audio.sfx('boing', { volume: 0.45, rate: 1.2 });
  stage.dust();

  await stage.driveTo(finishX, timing.finishMs * 0.6, 'Linear');
  stage.fx.burst(stage.layers.front, 'confetti', finishX, -210, 28);
  await stage.driveTo(finishX + 205, timing.finishMs * 0.4, 'Quad.easeOut');
  await stage.cheer(timing.cheerMs);
}
