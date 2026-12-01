/**
 * Wire trick: two posts, a cable and a valley. The track dips under the cable (geom.stunts.wires, car y = baseY + depth *
 * wireDip(u)); the art fills the dip with a dark valley so the car reads as riding the cable over a gap. The cable is two
 * thin rotated image spans (post -> car's wheels -> post, no live Graphics path) and sags to wherever the car is; with no
 * car on it the cable hangs straight-ish with a slight sag.
 */
import type Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH, type BuildFeature } from '../../core/runtime';
import type { PanelGeometry } from '../../core/types';
import { wireDip } from '../../logic/features';
import { stuntTexture } from '../paint/painted';
import { Fx } from '../panel/fx';
import { K } from '../textures';
import { BACK_DEPTH } from './decor';
import { landDust } from './dust';

type Wire = NonNullable<PanelGeometry['stunts']['wires']>[number];

/** Bake the dark valley that hides the ground dip: flat top at the track level, bowl bottom a bit below the dipped strip. */
function bakeValley(scene: Phaser.Scene, key: string, w: Wire): { x: number; y: number } | undefined {
  const A = STUNT_ART, pad = 6, x0 = w.x0, x1 = w.x1;
  const top = w.baseY - 2, bottom = w.baseY + w.depth + A.stripThick + A.wire.valleyBelowPx;
  const W = Math.ceil(x1 - x0) + 2 * pad, H = Math.ceil(bottom - top) + pad;
  const tex = scene.textures.exists(key) ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture) : scene.textures.createCanvas(key, W, H);
  if (!tex) return undefined;
  const g = tex.getContext();
  g.clearRect(0, 0, W, H);
  g.translate(pad - x0, -top);
  const lowY = (x: number): number => w.baseY + w.depth * wireDip((x - x0) / (x1 - x0)) + A.stripThick + A.wire.valleyBelowPx * 0.6;
  const path = (): void => {
    g.beginPath(); g.moveTo(x0, top);
    for (let i = 0; i <= 40; i++) { const x = x0 + ((x1 - x0) * i) / 40; g.lineTo(x, lowY(x)); }
    g.lineTo(x1, top); g.closePath();
  };
  path();
  const gr = g.createLinearGradient(0, top, 0, bottom);
  gr.addColorStop(0, '#2a2358'); gr.addColorStop(0.55, '#3a2f7a'); gr.addColorStop(1, '#5a3f8f');
  g.fillStyle = gr; g.fill();
  // soft glow near the bottom of the bowl + a few dusk-purple speckles so it reads as a deep valley
  g.save(); path(); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x0 + ((x1 - x0) * (i + 0.5)) / 9, w.baseY + w.depth * 0.7 + 18 * ((i * 7) % 3), 5 + (i % 3) * 2, 0, Math.PI * 2); g.fill(); }
  g.restore();
  path(); g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = '#1b1b3a'; g.stroke();
  tex.refresh();
  return { x: x0 - pad, y: top };
}

let nextId = 1;

export const wire: BuildFeature = (scene, seg, geom) => {
  const A = STUNT_ART.wire, fx = new Fx(scene, DEPTH.featureFront + 1);
  const si = geom.segments.indexOf(seg);
  const w = geom.stunts.wires?.find((q) => q.segment === si);
  if (!w) return { carAt(_u, s) { landDust(fx, s); }, update() {}, destroy() { fx.destroy(); } };

  const key = `stunt:wirevalley:${nextId++}`;
  const at = bakeValley(scene, key, w);
  const valley = at ? scene.add.image(at.x, at.y, key).setOrigin(0, 0).setDepth(BACK_DEPTH + 1) : undefined;

  // Posts: the texture's cable hook sits 14 px below its top of 160; scale so the hook lands on the anchor point.
  const post = (p: { x: number; y: number }): Phaser.GameObjects.Image => {
    const im = scene.add.image(p.x, w.baseY + 4, stuntTexture(scene, K.feat.wirePost)).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 2);
    return im.setScale(Math.max((w.baseY + 4 - p.y) / 146, 0.2));
  };
  const postL = post(w.postL), postR = post(w.postR);
  const spanKey = stuntTexture(scene, K.feat.wireSpan);
  const spans = [0, 1].map(() => scene.add.image(0, 0, spanKey).setOrigin(0, 0.5).setDepth(DEPTH.car - 2));

  const idle = { x: (w.postL.x + w.postR.x) / 2, y: (w.postL.y + w.postR.y) / 2 + A.idleSagPx };
  const cur = { ...idle };
  let onCar = false, sinceCar = 9, spark = 0, lastT = -1;
  const place = (im: Phaser.GameObjects.Image, a: { x: number; y: number }, b: { x: number; y: number }): void => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    im.setPosition(a.x, a.y).setRotation(Math.atan2(b.y - a.y, b.x - a.x)).setDisplaySize(len, A.cablePx);
  };
  const layout = (): void => { place(spans[0], w.postL, cur); place(spans[1], cur, w.postR); };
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
    destroy() { valley?.destroy(); postL.destroy(); postR.destroy(); spans.forEach((s) => s.destroy()); fx.destroy(); if (scene.textures.exists(key)) scene.textures.remove(key); },
  };
};
