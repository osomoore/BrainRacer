/** Simple baked icons (car, dino) for the workshop tiles. Each returns a texture key, 300 x 200. */
import Phaser from 'phaser';

export const ICON_W = 300;
export const ICON_H = 200;

export function carIconTexture(scene: Phaser.Scene): string {
  const key = 'ws:icon:car';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.lineStyle(8, 0x1b1b3a, 1);
  g.fillStyle(0x9bd7ff, 1);
  g.fillPoints([new Phaser.Geom.Point(90, 80), new Phaser.Geom.Point(125, 28), new Phaser.Geom.Point(205, 28), new Phaser.Geom.Point(245, 80)], true);
  g.strokePoints([new Phaser.Geom.Point(90, 80), new Phaser.Geom.Point(125, 28), new Phaser.Geom.Point(205, 28), new Phaser.Geom.Point(245, 80)], true);
  g.fillStyle(0xe8232a, 1);
  g.fillRoundedRect(20, 70, 260, 80, 28);
  g.strokeRoundedRect(20, 70, 260, 80, 28);
  g.fillStyle(0xffd23f, 1).fillCircle(262, 100, 10);
  for (const x of [80, 220]) {
    g.fillStyle(0x1b1b3a, 1).fillCircle(x, 152, 36);
    g.fillStyle(0xcfd8e3, 1).fillCircle(x, 152, 15);
  }
  g.generateTexture(key, ICON_W, ICON_H);
  g.destroy();
  return key;
}

/** Placeholder Faery Tale tile icon: wings, a leaf dress and a wand. Replaced by real art in the art phase. */
export function faeryIconTexture(scene: Phaser.Scene): string {
  const key = 'ws:icon:faery';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.lineStyle(8, 0x1b1b3a, 1);
  // wings behind the body
  g.fillStyle(0xd9c8ff, 1);
  g.fillEllipse(108, 78, 86, 116); g.strokeEllipse(108, 78, 86, 116);
  g.fillEllipse(192, 78, 86, 116); g.strokeEllipse(192, 78, 86, 116);
  // leaf dress (the default outfit)
  g.fillStyle(0x4fae3f, 1);
  const dress = [new Phaser.Geom.Point(150, 88), new Phaser.Geom.Point(112, 172), new Phaser.Geom.Point(188, 172)];
  g.fillPoints(dress, true); g.strokePoints(dress, true);
  // head and hair
  g.fillStyle(0xffd9b3, 1).fillCircle(150, 66, 32); g.strokeCircle(150, 66, 32);
  g.fillStyle(0xb05a28, 1);
  const hair = [new Phaser.Geom.Point(118, 60), new Phaser.Geom.Point(150, 28), new Phaser.Geom.Point(182, 60)];
  g.fillPoints(hair, true); g.strokePoints(hair, true);
  g.fillStyle(0x1b1b3a, 1).fillCircle(140, 70, 5).fillCircle(160, 70, 5);
  // wand with a sparkle tip
  g.lineStyle(9, 0x8a6a3f, 1).lineBetween(190, 138, 236, 92);
  g.fillStyle(0xffd23f, 1);
  g.fillTriangle(222, 92, 240, 62, 258, 92);
  g.fillTriangle(222, 80, 240, 110, 258, 80);
  g.generateTexture(key, ICON_W, ICON_H);
  g.destroy();
  return key;
}

export function dinoIconTexture(scene: Phaser.Scene): string {
  const key = 'ws:icon:dino';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.lineStyle(8, 0x1b1b3a, 1);
  g.fillStyle(0x2fb84f, 1);
  const tail = [new Phaser.Geom.Point(60, 110), new Phaser.Geom.Point(4, 150), new Phaser.Geom.Point(70, 140)];
  g.fillPoints(tail, true); g.strokePoints(tail, true);
  g.fillEllipse(140, 115, 190, 110); g.strokeEllipse(140, 115, 190, 110);
  g.fillRoundedRect(112, 135, 36, 56, 12); g.strokeRoundedRect(112, 135, 36, 56, 12);
  g.fillRoundedRect(170, 135, 36, 56, 12); g.strokeRoundedRect(170, 135, 36, 56, 12);
  g.fillCircle(232, 60, 48); g.strokeCircle(232, 60, 48);
  g.fillRoundedRect(232, 62, 62, 40, 16); g.strokeRoundedRect(232, 62, 62, 40, 16);
  g.fillStyle(0xffd23f, 1);
  for (const [x, y] of [[100, 62], [135, 52], [170, 58]] as const) g.fillTriangle(x - 14, y + 14, x, y - 16, x + 14, y + 14);
  g.fillStyle(0xffffff, 1).fillCircle(240, 48, 14);
  g.fillStyle(0x1b1b3a, 1).fillCircle(244, 50, 7);
  g.generateTexture(key, ICON_W, ICON_H);
  g.destroy();
  return key;
}
