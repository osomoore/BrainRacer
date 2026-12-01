import { WS_RUN } from '../../config';
import { prop } from '../common/draw';
import { T } from '../common/props';
import type { StageContext } from '../types';
import { Act, backdrop } from './kit';

/** A short, always-successful sunny meadow run for the opening Fun Run card. */
export default async function playFunRun(ctx: StageContext): Promise<void> {
  const a = new Act(ctx);
  ctx.layer.once('destroy', () => a.dispose());
  const timing = WS_RUN.funRun;
  try {
    backdrop(a, 'meadow', { sunAt: [a.W * 0.18, 145, 0.78], clouds: 3 });
    a.img('flowers', a.W * 0.12, a.gy + 8, 0.8);
    a.img('flowers', a.W * 0.91, a.gy + 8, 0.9);

    const logX = a.W * 0.47;
    a.img('log', logX, a.gy + 5, 0.68);
    const puddleX = a.W * 0.72;
    prop(a.scene, a.world, T.puddle(270, 58), puddleX, a.gy + 14);

    a.place(-130);
    await a.wait(0);
    await a.walkTo(a.W * 0.27, timing.enterMs, 'run');

    a.play('crouch');
    a.sfx('boing', { volume: 0.5 });
    await a.hop(115, timing.hopMs, logX + 120);
    a.sfx('step', { volume: 0.6 });

    await a.walkTo(puddleX - 75, timing.splashMs * 0.55, 'run');
    a.sfx('splash', { volume: 0.72 });
    void a.burst('drop', a.root.x, a.gy, { n: 7, scale: 0.8, spread: 130 });
    await a.walkTo(puddleX + 95, timing.splashMs * 0.45, 'run');
    void a.burst('drop', a.root.x, a.gy, { n: 8, scale: 0.85, spread: 145 });
    a.sfx('splash', { volume: 0.58 });

    await a.walkTo(a.W * 0.87, timing.finishMs, 'walk', 'Sine.easeOut');
    await a.celebrate(timing.cheerMs);
  } finally {
    a.dispose();
  }
}
