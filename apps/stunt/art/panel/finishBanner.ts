/** Finish banner: a checkered-flag arch across the track after the last gate. The picture is one baked texture. */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH } from '../../core/runtime';
import { K } from '../textures';
import { stuntTexture } from '../paint/painted';

/** Place the banner with its feet on the ground at `groundY` (it sits behind the car so the car rolls through). */
export function buildFinishBanner(scene: Phaser.Scene, x: number, groundY: number): Phaser.GameObjects.Image {
  const A = STUNT_ART.finish;
  return scene.add.image(x, groundY + 6, stuntTexture(scene, K.deco.finish)).setOrigin(0.5, 1).setDisplaySize(A.w, A.h).setDepth(DEPTH.ground + 3);
}
