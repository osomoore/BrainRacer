/**
 * Feature scenery + reactions. Each feature sits on the flat ground of its segment: a `back` piece behind the car
 * (depth scenery) and a `front` piece in front of it (DEPTH.featureFront) so the car seems to drive inside/through.
 * Pieces are registered textures (art/textures.ts); only placement and reactions live here.
 */
import type Phaser from 'phaser';
import { STUNT_ART, STUNT_GEOM } from '../../config';
import { DEPTH, type BuildFeature, type FeatureView } from '../../core/runtime';
import type { FeatureId, PanelGeometry, PathSample, Segment } from '../../core/types';
import { LOOP_TEX } from '../paint/drawFeatures';
import { stuntTexture } from '../paint/painted';
import { Fx, type FxKind } from '../panel/fx';
import { mulberry32 } from '../panel/geom';
import { K } from '../textures';

const BACK_DEPTH = DEPTH.ground + 5;

interface Ctx { scene: Phaser.Scene; seg: Segment; geom: PanelGeometry; seed: number; xm: number; len: number; yG: number }
const ctx = (scene: Phaser.Scene, seg: Segment, geom: PanelGeometry, seed: number): Ctx =>
  ({ scene, seg, geom, seed, xm: (seg.x0 + seg.x1) / 2, len: seg.x1 - seg.x0, yG: geom.groundY - seg.h0 * geom.unitPx });

/** Back + front image pair, stretched to the segment width, standing on the ground line. */
function pair(c: Ctx, back: string, front: string, widthMul = 1): Phaser.GameObjects.Image[] {
  const mk = (key: string, depth: number) => c.scene.add.image(c.xm, c.yG, stuntTexture(c.scene, key)).setOrigin(0.5, 1).setDepth(depth);
  const b = mk(back, BACK_DEPTH), f = mk(front, DEPTH.featureFront);
  for (const im of [b, f]) im.setDisplaySize(c.len * widthMul, im.height);
  return [b, f];
}

/** Throttled sprayer: `carAt` emits a burst every `sprayEvery` seconds. */
function sprayer(c: Ctx, images: Phaser.GameObjects.Image[], kind: FxKind, count: number, dx: number, dy: number, extra?: (s: PathSample, fx: Fx) => void): FeatureView {
  const fx = new Fx(c.scene, DEPTH.featureFront + 1);
  let cool = 0;
  return {
    carAt(_u, s) {
      if (cool > 0) return;
      cool = STUNT_ART.sprayEvery;
      fx.burst(kind, s.x + dx, s.y + dy, count);
      extra?.(s, fx);
    },
    update(dt) { cool -= dt; },
    destroy() { images.forEach((i) => i.destroy()); fx.destroy(); },
  };
}

const snow: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  return sprayer(c, pair(c, K.feat.snowBack, K.feat.snowFront), 'snow', 7, -30, -34);
};

const mud: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  return sprayer(c, pair(c, K.feat.mudBack, K.feat.mudFront), 'mud', 6, -20, -26);
};

const water: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const images = pair(c, K.feat.waterBack, K.feat.waterFront);
  const ripples = Array.from({ length: 4 }, () => scene.add.image(0, 0, stuntTexture(scene, K.fx.ring)).setVisible(false).setDepth(DEPTH.featureFront + 1).setTint(0xffffff));
  const ages = [1, 1, 1, 1];
  let next = 0, rcool = 0;
  const base = sprayer(c, images, 'drops', 7, 0, -38);
  return {
    carAt(u, s) {
      base.carAt(u, s);
      if (rcool > 0) return;
      rcool = 0.16;
      ripples[next].setPosition(s.x - 10, c.yG - 28); ages[next] = 0; next = (next + 1) % ripples.length;
    },
    update(dt) {
      base.update(dt); rcool -= dt;
      ripples.forEach((r, i) => {
        if (ages[i] >= 1) { r.setVisible(false); return; }
        ages[i] = Math.min(1, ages[i] + dt / 0.6);
        r.setVisible(true).setScale(0.5 + ages[i] * 1.6, 0.4 + ages[i] * 0.6).setAlpha(1 - ages[i]);
      });
    },
    destroy() { base.destroy(); ripples.forEach((r) => r.destroy()); },
  };
};

const hoops: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const rnd = mulberry32(seed ^ 0x51ed);
  const n = c.len >= 480 ? 2 + Math.floor(rnd() * 2) : 2;
  const cy = c.yG - STUNT_ART.hoopCenterUnits * geom.unitPx;
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  const hs = Array.from({ length: n }, (_, i) => {
    const x = seg.x0 + c.len * (0.22 + (0.56 * i) / Math.max(1, n - 1));
    const back = scene.add.image(x, cy, stuntTexture(scene, K.feat.hoopBack)).setDepth(BACK_DEPTH);
    // The near half is the left half of the texture: draw it in front, offset so it lines up with the back ring.
    const front = scene.add.image(x, cy, stuntTexture(scene, K.feat.hoopFront)).setDepth(DEPTH.featureFront);
    return { x, back, front, pop: 0 };
  });
  let lastX = -Infinity;
  return {
    carAt(u, s) {
      if (u < 0.02) lastX = -Infinity;
      for (const h of hs) if (lastX < h.x && s.x >= h.x) { fx.burst('sparkle', h.x, cy, 14); h.pop = 1; }
      lastX = s.x;
    },
    update(dt) {
      for (const h of hs) {
        h.pop = Math.max(0, h.pop - dt * 2.5);
        const sc = 1 + 0.18 * h.pop;
        h.back.setScale(sc); h.front.setScale(sc);
      }
    },
    destroy() { hs.forEach((h) => { h.back.destroy(); h.front.destroy(); }); fx.destroy(); },
  };
};

const loop: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const k = STUNT_GEOM.loopRadius / 170;
  const oy = LOOP_TEX.ground / LOOP_TEX.h;
  const back = scene.add.image(c.xm, c.yG, stuntTexture(scene, K.feat.loopBack)).setOrigin(0.5, oy).setScale(k).setDepth(BACK_DEPTH);
  const front = scene.add.image(c.xm, c.yG, stuntTexture(scene, K.feat.loopFront)).setOrigin(0.5, oy).setScale(k).setDepth(DEPTH.featureFront);
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let cool = 0, prevU = 0;
  void seed;
  return {
    carAt(u, s) {
      if (cool <= 0 && u > 0.2 && u < 0.85) { cool = 0.12; fx.burst('sparkle', s.x, s.y, 2); }
      if (prevU < 0.5 && u >= 0.5) fx.burst('confetti', c.xm, c.yG - STUNT_GEOM.loopRadius * 2, 8);
      prevU = u;
    },
    update(dt) { cool -= dt; },
    destroy() { back.destroy(); front.destroy(); fx.destroy(); },
  };
};

/** Placeholder for features whose art is still to come: the ground shape itself is drawn by the panel. */
const plain: BuildFeature = () => ({ carAt() {}, update() {}, destroy() {} });

export const FEATURE_ART_MAP: Record<FeatureId, BuildFeature> = { loop, snow, water, hoops, mud, hill: plain, dip: plain, gap: plain, bounce: plain };
