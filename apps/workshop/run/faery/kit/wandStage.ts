import { WS_RUN } from '../../../config';
import { bakeKey, fl, poly } from '../../common/draw';
import { along } from '../../common/fx';
import type { SideStage } from '../../common/side';

const T = WS_RUN.faeryWand;

export async function walkFaery(stage: SideStage, x: number, ms: number): Promise<void> {
  const { ctx, car } = stage;
  ctx.rig.play('walk');
  ctx.audio.sfx('step', { volume: 0.42 });
  await ctx.tween({ targets: car, x, duration: ms, ease: 'Sine.easeInOut' });
  ctx.rig.play('idle');
}

/** A bead of light charges at the fitted wand tip, curves toward the prop, and leaves a soft halo. */
export async function castWand(stage: SideStage, target: { x: number; y: number }, color: number): Promise<void> {
  const { ctx } = stage;
  const anchor = ctx.rig.anchor('wandTip');
  const start = {
    x: stage.car.x + anchor.x * stage.car.scaleX,
    y: stage.car.y + anchor.y * stage.car.scaleY,
  };
  const key = bakeKey(ctx.scene, 'faery:wandLight', 72, 72, (g) => {
    const light = g.createRadialGradient(36, 36, 2, 36, 36, 35);
    light.addColorStop(0, '#ffffff');
    light.addColorStop(0.42, '#ffffffbb');
    light.addColorStop(1, '#ffffff00');
    g.fillStyle = light;
    g.fillRect(0, 0, 72, 72);
    fl(g, '#ffffff', poly([[36, 13], [40, 32], [59, 36], [40, 40], [36, 59], [32, 40], [13, 36], [32, 32]]));
  });
  const motes = Array.from({ length: 7 }, () =>
    stage.add('front', ctx.scene.add.image(start.x, start.y, key).setTint(color).setAlpha(0)));
  const light = motes[0].setAlpha(1).setScale(0.12);
  ctx.rig.play('idle');
  ctx.audio.sfx('sparkle', { volume: 0.55 });
  await along(ctx, T.chargeMs, (t) => light.setScale(0.12 + 0.62 * t).setAngle(t * 60), 'Sine.easeInOut');
  await along(ctx, T.flightMs, (t) => {
    motes.forEach((mote, i) => {
      const p = Math.max(0, t - i * 0.054);
      const arc = Math.sin(Math.PI * p);
      mote.setPosition(start.x + (target.x - start.x) * p, start.y + (target.y - start.y) * p - 72 * arc);
      mote.setScale(0.72 / (1 + 0.38 * i)).setAlpha(p > 0 ? 0.95 - 0.11 * i : 0);
    });
  });
  const halo = stage.add('front', ctx.scene.add.circle(target.x, target.y, 37).setStrokeStyle(5, color, 0.9));
  await along(ctx, T.haloMs, (t) => {
    halo.setScale(0.4 + t * 1.5).setAlpha(1 - t);
    motes.forEach((mote, i) => mote.setAlpha((0.95 - 0.11 * i) * (1 - t)));
  }, 'Quad.easeOut');
  halo.destroy();
  motes.forEach((mote) => mote.destroy());
}
