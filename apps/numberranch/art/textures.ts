/**
 * Placeholder art: every texture is baked ONCE (via Graphics.generateTexture) and reused — no live
 * Graphics drawing in the render loop (project rule: rounded rects/paths are re-triangulated every
 * frame per camera otherwise). ComfyUI art replaces these later.
 */
import Phaser from 'phaser';
import { RIDE, WORLD } from '../config';

export const TEX = {
  grassTile: 'nr.grass',
  rock: 'nr.rock',
  cactus: 'nr.cactus',
  cliff: 'nr.cliff',
  rider: (slot: 0 | 1) => `nr.rider${slot}`,
  lariat: 'nr.lariat',
} as const;

const RIDER_COLORS: readonly number[] = [0xffd43b, 0x4dabf7];

function ensure(scene: Phaser.Scene, key: string, build: (g: Phaser.GameObjects.Graphics) => { w: number; h: number }): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics();
  const { w, h } = build(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Builds every placeholder texture this scene needs (idempotent: a shared `scene.textures` cache survives
 *  scene restarts, so this is safe to call from every scene's create()). */
export function buildPlaceholderArt(scene: Phaser.Scene): void {
  // Grass tile: a flat green square with a slightly darker fleck pattern (baked, tiled via TileSprite).
  ensure(scene, TEX.grassTile, (g) => {
    const size = 128;
    g.fillStyle(0x5fb94c, 1).fillRect(0, 0, size, size);
    g.fillStyle(0x4ea33d, 1);
    for (let i = 0; i < 10; i++) {
      const x = (i * 37) % size, y = (i * 53) % size;
      g.fillRect(x, y, 6, 6);
    }
    return { w: size, h: size };
  });

  ensure(scene, TEX.rock, (g) => {
    const r = WORLD.rockRadius[1];
    const d = r * 2;
    g.fillStyle(0x8a8a8a, 1).fillCircle(r, r, r);
    g.fillStyle(0x6f6f6f, 1).fillCircle(r - r * 0.25, r - r * 0.2, r * 0.55);
    return { w: d, h: d };
  });

  ensure(scene, TEX.cactus, (g) => {
    const r = WORLD.cactusRadius[1];
    const d = r * 2;
    g.fillStyle(0x3f8f4a, 1).fillCircle(r, r, r);
    g.fillStyle(0x2f7a3a, 1).fillCircle(r, r, r * 0.6);
    return { w: d, h: d };
  });

  // One straight cliff "tile" stretched per-segment length by scaling the sprite — avoids baking a
  // different texture per random segment length.
  ensure(scene, TEX.cliff, (g) => {
    const w = 64, h = 64;
    g.fillStyle(0x9a6a3f, 1).fillRect(0, 0, w, h);
    g.fillStyle(0x7a4f2d, 1).fillRect(0, h - 14, w, 14);
    return { w, h };
  });

  for (const slot of [0, 1] as const) {
    ensure(scene, TEX.rider(slot), (g) => {
      const r = RIDE.radius;
      const d = r * 2;
      const color = RIDER_COLORS[slot];
      g.fillStyle(color, 1).fillCircle(r, r, r);
      g.lineStyle(4, 0x14213d, 1).strokeCircle(r, r, r);
      // Nose wedge pointing +x (the drawing convention: everything faces +x at angle 0).
      g.fillStyle(0x14213d, 1);
      g.beginPath();
      g.moveTo(d - 6, r);
      g.lineTo(r + r * 0.25, r - r * 0.4);
      g.lineTo(r + r * 0.25, r + r * 0.4);
      g.closePath();
      g.fillPath();
      return { w: d, h: d };
    });
  }

  ensure(scene, TEX.lariat, (g) => {
    const r = 34;
    const d = r * 2;
    g.lineStyle(6, 0xd8b36a, 1).strokeCircle(r, r, r - 4);
    return { w: d, h: d };
  });
}
