import type Phaser from 'phaser';

/** Split the supplied troll at the tunic so the two feet can take alternating steps. */
export function stepTrollAside(troll: Phaser.GameObjects.Image, distance: number, supplied: boolean): void {
  const { scene, x, y, texture, width, height, originX, originY, scaleX, scaleY } = troll;
  const step = { t: 0 };
  const feet: Phaser.GameObjects.Image[] = [];
  if (supplied) {
    const split = 145;
    const top = 250;
    const legs = [[0, split], [split, width - split]];
    for (const [left, footWidth] of legs) {
      const foot = scene.add.image(x, y, texture.key).setOrigin(originX, originY).setScale(scaleX, scaleY);
      foot.setCrop(left, top, footWidth, height - top);
      scene.children.moveBelow(foot, troll);
      feet.push(foot);
    }
    troll.setCrop(0, 0, width, 274);
  }
  scene.tweens.add({
    targets: step, t: 1, duration: 980, ease: 'Sine.inOut',
    onUpdate: () => {
      const stride = step.t * Math.PI * 4;
      const nextX = x + distance * step.t;
      troll.setPosition(nextX, y - Math.abs(Math.sin(stride)) * 7);
      troll.setAngle(Math.sin(stride) * 4);
      for (const [index, foot] of feet.entries()) {
        const pace = Math.sin(stride + index * Math.PI);
        foot.setPosition(nextX + pace * 12, y - Math.max(0, pace) * 14);
      }
    },
    onComplete: () => {
      troll.setPosition(x + distance, y).setAngle(0);
      if (supplied) troll.setCrop();
      for (const foot of feet) foot.destroy();
    },
  });
}
