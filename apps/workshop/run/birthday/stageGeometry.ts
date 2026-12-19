import type Phaser from 'phaser';

/** Stage-relative positions shared by wide and portrait birthday panes. */
export function birthdayStageGeometry(w: number, h: number) {
  const tall = h > w;
  return {
    floorY: h * (tall ? 0.69 : 0.72),
    actorStartX: w * (tall ? 0.16 : 0.18),
    actorActionX: w * (tall ? 0.34 : 0.40),
    propX: w * (tall ? 0.64 : 0.73),
    propMaxW: w * (tall ? 0.55 : 0.34),
    propMaxH: h * (tall ? 0.31 : 0.48),
    laneMinX: w * 0.08,
    laneMaxX: w * 0.92,
  };
}

/** Fit a story prop inside its stage area while keeping its authored proportions. */
export function fitBirthdayProp(scene: Phaser.Scene, image: Phaser.GameObjects.Image, maxW: number, maxH: number): void {
  const texture = scene.textures.get(image.texture.key);
  const frame = texture.get(image.frame.name);
  const scale = Math.min(maxW / frame.width, maxH / frame.height);
  image.setScale(scale);
}
