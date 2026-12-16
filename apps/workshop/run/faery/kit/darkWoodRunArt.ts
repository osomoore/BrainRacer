import type Phaser from 'phaser';
import { bakeKey } from '../../common/draw';

/**
 * Soft round halo texture for the lantern's pool of light — the same additive-glow technique used by the
 * `FaeryDarkWoodArt` review scene (apps/workshop/dev/FaeryDarkWoodArt.ts), kept here for the run scene so it
 * doesn't depend on dev-only code.
 */
export function lightTexture(scene: Phaser.Scene): string {
  return bakeKey(scene, 'faery:darkWood:run:glow', 192, 192, (g) => {
    const glow = g.createRadialGradient(96, 96, 2, 96, 96, 96);
    glow.addColorStop(0, '#ffffffcc');
    glow.addColorStop(0.35, '#ffffff69');
    glow.addColorStop(0.74, '#ffffff26');
    glow.addColorStop(1, '#ffffff00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 192, 192);
  });
}
