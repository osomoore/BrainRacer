import type Phaser from 'phaser';
import { partImage } from '../bake';
import { fl, line, ol, spec } from '../../run/common/draw';
import { BALLET_FIT, balletArt } from './balletArt';
import type { FaeryProfilePose } from './lineupParts';

const flat = (name: string, color: string, shine: string) =>
  spec('faery:profile-shoe:' + name, 64, 36, (g) => {
    ol(g, color, (p) => {
      p.moveTo(9, 18); p.quadraticCurveTo(20, 22, 35, 15);
      p.quadraticCurveTo(40, 21, 52, 21); p.quadraticCurveTo(62, 24, 56, 31);
      p.quadraticCurveTo(32, 35, 9, 32); p.quadraticCurveTo(5, 26, 9, 18);
      p.closePath();
    }, 3);
    line(g, 14, 28, 48, 27, 2, shine);
  }, 29, 29);

const boot = spec('faery:profile-shoe:climbing', 63, 64, (g) => {
  ol(g, '#9c6a44', (p) => {
    p.moveTo(11, 10); p.lineTo(34, 10); p.lineTo(31, 38);
    p.quadraticCurveTo(38, 46, 50, 47); p.quadraticCurveTo(60, 49, 55, 57);
    p.quadraticCurveTo(30, 62, 11, 58); p.quadraticCurveTo(6, 54, 10, 43);
    p.closePath();
  }, 3.5);
  line(g, 13, 15, 31, 15, 6, '#558d85');
  line(g, 16, 25, 29, 25, 2.5, '#dfb285');
  line(g, 16, 33, 28, 33, 2.5, '#dfb285');
  line(g, 14, 54, 48, 54, 2, '#dfb285');
}, 26, 55);

const fin = spec('faery:profile-shoe:flippers', 80, 41, (g) => {
  ol(g, '#388f9d', (p) => {
    p.moveTo(10, 16); p.quadraticCurveTo(21, 21, 33, 16);
    p.lineTo(40, 23); p.quadraticCurveTo(65, 22, 74, 31);
    p.quadraticCurveTo(71, 38, 56, 37); p.lineTo(13, 35);
    p.quadraticCurveTo(6, 31, 10, 16); p.closePath();
  }, 3);
  fl(g, '#68c7ce', (p) => {
    p.moveTo(34, 26); p.quadraticCurveTo(57, 24, 68, 32);
    p.quadraticCurveTo(53, 35, 35, 32); p.closePath();
  });
  line(g, 39, 29, 61, 31, 2, '#cbf1df');
}, 26, 31);

const SINGLE_SHOES = {
  'shoes.glass': flat('glass', '#83c2e6', '#e7fbfe'),
  'shoes.ruby': flat('ruby', '#b94960', '#ffd280'),
  'shoes.climbing': boot,
  'shoes.flippers': fin,
} as const;

/** The far and near legs use separate shoes in motion, each fitted to its foot. */
export function profileFootwear(scene: Phaser.Scene, shoe: string, pose: FaeryProfilePose): Phaser.GameObjects.Image[] {
  const single = SINGLE_SHOES[shoe as keyof typeof SINGLE_SHOES];
  const ballet = shoe === 'shoes.ballet';
  if (!ballet && (!single || pose === 'stand')) return [];
  return BALLET_FIT[pose].map(([x, y, scale, angle], foot) => {
    const part = ballet ? (foot === 0 ? balletArt.far : balletArt.near) : single;
    const image = partImage(scene, part, x, y);
    const fittedAngle = single === boot && pose === 'hover' ? (foot === 0 ? 33 : 24) : angle;
    image.setScale(image.scaleX * scale).setAngle(fittedAngle);
    if (!ballet && foot === 0) image.setTint(0xc6b6c3);
    return image;
  });
}
