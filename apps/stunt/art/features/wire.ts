/**
 * Wire trick: a pit between two ground edges (ground/pit art in art/panel/ground.ts) and a cable anchored at ground height
 * on both edges (geom.stunts.wires, car y = baseY + depth * wireDip(u)). The cable is two thin rotated image spans
 * (anchor -> car's wheels -> anchor, no live Graphics path): straight when nobody is on it, sagging under the car.
 */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH, type BuildFeature } from '../../core/runtime';
import { stuntTexture } from '../paint/painted';
import { Fx } from '../panel/fx';
import { K } from '../textures';
import { BACK_DEPTH } from './decor';
import { landDust } from './dust';

export const wire: BuildFeature = (scene, seg, geom) => {
  const A = STUNT_ART.wire, fx = new Fx(scene, DEPTH.featureFront + 1);
  const si = geom.segments.indexOf(seg);
  const w = geom.stunts.wires?.find((q) => q.segment === si);
  if (!w) return { carAt(_u, s) { landDust(fx, s); }, update() {}, destroy() { fx.destroy(); } };

  // Small anchor posts just outside each pit lip; the cable itself is anchored at ground height on the lip.
  const post = (x: number, side: number): Phaser.GameObjects.Image =>
    scene.add.image(x + side * 16, w.baseY + 4, stuntTexture(scene, K.feat.wirePost)).setOrigin(0.5, 1).setScale(A.postScale).setDepth(BACK_DEPTH + 2);
  const postL = post(w.x0, -1), postR = post(w.x1, 1);
  const anchorL = { x: w.postL.x, y: w.postL.y - A.wheelUpPx }, anchorR = { x: w.postR.x, y: w.postR.y - A.wheelUpPx };
  const spanKey = stuntTexture(scene, K.feat.wireSpan);
  const spans = [0, 1].map(() => scene.add.image(0, 0, spanKey).setOrigin(0, 0.5).setDepth(DEPTH.car - 2));

  const idle = { x: (anchorL.x + anchorR.x) / 2, y: (anchorL.y + anchorR.y) / 2 + A.idleSagPx };
  const cur = { ...idle };
  let onCar = false, sinceCar = 9, spark = 0, lastT = -1;
  const place = (im: Phaser.GameObjects.Image, a: { x: number; y: number }, b: { x: number; y: number }): void => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    im.setPosition(a.x, a.y).setRotation(Math.atan2(b.y - a.y, b.x - a.x)).setDisplaySize(len, A.cablePx);
  };
  const layout = (): void => { place(spans[0], anchorL, cur); place(spans[1], cur, anchorR); };
  layout();

  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) { onCar = false; sinceCar = 9; }
      lastT = s.t;
      landDust(fx, s);
      if (s.x > w.x0 && s.x < w.x1) {
        onCar = true; sinceCar = 0;
        cur.x = s.x; cur.y = s.y - A.wheelUpPx;
        layout();
        spark -= 0.016;
        if (spark <= 0 && !s.airborne) { spark = A.sparkEvery; fx.burst('sparkle', s.x - 10, s.y - A.wheelUpPx, 1); }
      }
    },
    update(dt) {
      sinceCar += dt;
      if (onCar && sinceCar > 0.12) onCar = false;
      if (!onCar) {
        // the cable springs back to its idle hang
        const k = 1 - Math.exp(-9 * dt);
        cur.x += (idle.x - cur.x) * k; cur.y += (idle.y - cur.y) * k;
        layout();
      }
    },
    destroy() { postL.destroy(); postR.destroy(); spans.forEach((s) => s.destroy()); fx.destroy() },
  };
};
