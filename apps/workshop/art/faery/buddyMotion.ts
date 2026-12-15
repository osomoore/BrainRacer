import type Phaser from 'phaser';
import { partImage } from '../bake';
import { fl, line, ol, spec } from '../../run/common/draw';

/** Crouch, push off, stretch in the air, and absorb the landing over one beat. */
export function frogHop(frog: Phaser.GameObjects.Image, rise: number, distance = 0) {
  const { x, y, scaleX, scaleY } = frog;
  return (t: number): void => {
    const air = Math.max(0, Math.min(1, (t - 0.16) / 0.66));
    const lift = Math.sin(Math.PI * air);
    const crouch = Math.sin(Math.PI * Math.min(t / 0.22, 1));
    const landing = Math.sin(Math.PI * Math.max(0, (t - 0.75) / 0.25));
    const squash = crouch * 0.19 + landing * 0.18;
    frog.setPosition(x + distance * air, y - rise * lift);
    frog.setScale(scaleX * (1 + squash - lift * 0.1), scaleY * (1 - squash + lift * 0.16));
    frog.setAngle(-13 * lift * Math.cos(Math.PI * air));
  };
}

/** An alert lean followed by a short bound and a return to the planted pose. */
export function animateSquirrel(scene: Phaser.Scene, squirrel: Phaser.GameObjects.Image): void {
  const { x, y, scaleX, scaleY } = squirrel;
  const phase = { t: 0 };
  scene.tweens.add({
    targets: phase, t: 1, duration: 760, repeatDelay: 1700, yoyo: true, repeat: -1,
    onUpdate: () => {
      const lift = Math.sin(Math.PI * phase.t);
      const alert = Math.sin(Math.PI * Math.min(1, phase.t * 4));
      squirrel.setPosition(x + 36 * phase.t, y - 21 * lift);
      squirrel.setScale(scaleX * (1 + lift * 0.1), scaleY * (1 - alert * 0.15));
      squirrel.setAngle(alert * 8 - lift * 5);
    },
  });
}

const flightWing = spec('faery:buddyArt:wren:far-wing', 72, 66, (g) => {
  ol(g, '#a77e62', (p) => {
    p.moveTo(60, 12); p.quadraticCurveTo(30, 8, 7, 24);
    p.quadraticCurveTo(12, 34, 23, 36); p.quadraticCurveTo(22, 47, 35, 52);
    p.quadraticCurveTo(38, 60, 47, 56); p.quadraticCurveTo(64, 50, 60, 12);
    p.closePath();
  }, 3.5);
  fl(g, '#c89d77', (p) => {
    p.moveTo(56, 19); p.quadraticCurveTo(33, 16, 15, 26);
    p.quadraticCurveTo(35, 32, 48, 48); p.quadraticCurveTo(55, 39, 56, 19);
    p.closePath();
  });
  line(g, 22, 27, 50, 37, 2, '#e0bc92');
}, 58, 19);

export function animateWren(scene: Phaser.Scene, wren: Phaser.GameObjects.Image, scale: number): void {
  const root = scene.add.container(wren.x, wren.y);
  wren.setPosition(0, 0);
  const wing = partImage(scene, flightWing, -12 * scale, -39 * scale);
  wing.setScale(wing.scaleX * scale);
  root.add([wing, wren]);
  const y = root.y;
  const phase = { t: 0 };
  scene.tweens.add({
    targets: phase, t: 1, duration: 1350, repeat: -1,
    onUpdate: () => {
      const flight = phase.t * 2 * Math.PI;
      root.setY(y - 29 * (1 - Math.cos(flight)) / 2);
      wren.setAngle(Math.sin(flight) * 7);
      wing.setAngle(-17 + Math.sin(flight * 4) * 42);
    },
  });
}
