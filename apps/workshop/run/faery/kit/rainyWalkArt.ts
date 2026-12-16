/**
 * Rainy Walk kit: the puddle/rain/ripple art already baked for the "Caught in the Rain" sketch
 * (apps/workshop/dev/FaeryRainyWalk.ts), reused here under the same keys, plus a tiny ambient-rain
 * overlay so the run scene feels like the same wet meadow without duplicating the dev scene's art spike.
 */
import Phaser from 'phaser';
import type { Rng } from '../../../core/rng';
import { bakeKey, fl, line } from '../../common/draw';
import type { SideStage } from '../../common/side';

/** Flat puddle lying on the meadow path. Same key/art as the dev sketch stage. */
export function rainPuddle(scene: Phaser.Scene): string {
  return bakeKey(scene, 'faery:rainyWalk:puddle', 196, 46, (g) => {
    fl(g, '#4d6a71', (c) => {
      c.moveTo(7, 27);
      c.bezierCurveTo(16, 16, 45, 18, 65, 10);
      c.bezierCurveTo(94, -1, 104, 18, 127, 15);
      c.bezierCurveTo(174, 9, 211, 24, 179, 32);
      c.bezierCurveTo(159, 39, 112, 32, 85, 40);
      c.bezierCurveTo(55, 47, 8, 38, 7, 27);
    });
    fl(g, '#89b7cb', (c) => c.ellipse(88, 26, 68, 9, -0.03, 0, Math.PI * 2));
    line(g, 112, 23, 150, 22, 2, '#d3e6eb');
  });
}

function rainStreak(scene: Phaser.Scene): string {
  return bakeKey(scene, 'faery:rainyWalk:rain', 13, 31, (g) => { line(g, 11, 2, 3, 27, 2, '#e6f5ff'); });
}

interface Drop { sprite: Phaser.GameObjects.Image; x: number; y: number; speed: number }

/**
 * Cosy, continuous rain across the whole visible screen (overlay space, so it ignores camera scroll).
 * Stops (and cleans up its own update hook) on .stop(), and self-cleans if the stage's layer is destroyed first.
 */
export function ambientRain(stage: SideStage, rng: Rng): { stop(): void } {
  const { ctx } = stage;
  const sc = ctx.scene;
  const { w, h } = ctx.size;
  const streak = rainStreak(sc);
  const falling = sc.add.container();
  stage.overlay.add(falling);
  const n = Math.round(w / 11);
  const drops: Drop[] = Array.from({ length: n }, () => ({
    sprite: sc.add.image(0, 0, streak).setAlpha(rng.range(0.18, 0.46)).setScale(rng.range(0.55, 1.05)),
    x: rng.range(0, w), y: rng.range(-h * 0.4, h * 0.5), speed: rng.range(320, 560),
  }));
  falling.add(drops.map((d) => d.sprite));
  let dead = false;
  const tick = (_t: number, dtMs: number) => {
    if (dead) return;
    const dt = Math.min(dtMs, 50) / 1000;
    for (const d of drops) {
      d.y += d.speed * dt;
      d.x -= d.speed * 0.22 * dt;
      if (d.y > h * 0.52 || d.x < -20) { d.x = rng.range(0, w + 160); d.y = -h * 0.6; }
      d.sprite.setPosition(d.x, d.y);
    }
  };
  sc.events.on(Phaser.Scenes.Events.UPDATE, tick);
  const stop = (): void => {
    if (dead) return;
    dead = true;
    sc.events.off(Phaser.Scenes.Events.UPDATE, tick);
    if (falling.scene) falling.destroy();
  };
  ctx.layer.once('destroy', stop);
  return { stop };
}
