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
import { BACK_DEPTH, flutterFlags, gapSpots, gapsIn, placeSpots } from './decor';
import { landDust } from './dust';
import { mud, water } from './pools';
import { wire } from './wire';
import type { DecoSpot } from './decor';
import { crestsIn, kickerIn } from '../panel/spans';
import { stuntTexture } from '../paint/painted';
import { Fx, type FxKind } from '../panel/fx';
import { yOnPolyline } from '../panel/geom';
import { K } from '../textures';

/** Flag flutter for a view's images (cheap scaleX wobble, flags tagged by placeSpots). */
const flutter = (imgs: Phaser.GameObjects.Image[], _dt: number): void => flutterFlags(imgs, performance.now() / 1000);

const segIndex = (geom: PanelGeometry, seg: Segment): number => geom.segments.indexOf(seg);

interface Ctx { scene: Phaser.Scene; seg: Segment; geom: PanelGeometry; seed: number; xm: number; len: number; yG: number }
const ctx = (scene: Phaser.Scene, seg: Segment, geom: PanelGeometry, seed: number): Ctx =>
  ({ scene, seg, geom, seed, xm: (seg.x0 + seg.x1) / 2, len: seg.x1 - seg.x0, yG: geom.groundY - seg.h0 * geom.unitPx });

/** Back + front image pair, stretched over [x0, x1] (default the segment), standing on the ground line. */
function pair(c: Ctx, back: string, front: string, x0 = c.seg.x0, x1 = c.seg.x1): Phaser.GameObjects.Image[] {
  const mk = (key: string, depth: number) => c.scene.add.image((x0 + x1) / 2, c.yG, stuntTexture(c.scene, key)).setOrigin(0.5, 1).setDepth(depth);
  const b = mk(back, BACK_DEPTH), f = mk(front, DEPTH.featureFront);
  for (const im of [b, f]) im.setDisplaySize(x1 - x0, im.height);
  return [b, f];
}

/** The slow zone of a segment (flat part where snow/water/mud sits), or the segment itself. */
function zoneOf(c: Ctx): { x0: number; x1: number } {
  const i = segIndex(c.geom, c.seg);
  return c.geom.stunts.slows.find((z) => z.segment === i) ?? { x0: c.seg.x0 + c.len * 0.1, x1: c.seg.x1 - c.len * 0.1 };
}

/** Throttled sprayer: `carAt` emits a burst every `sprayEvery` seconds while the car rolls through the zone. */
function sprayer(c: Ctx, images: Phaser.GameObjects.Image[], kind: FxKind, count: number, dx: number, dy: number, extra?: (s: PathSample, fx: Fx) => void): FeatureView {
  const fx = new Fx(c.scene, DEPTH.featureFront + 1);
  const z = zoneOf(c);
  let cool = 0;
  return {
    carAt(_u, s) {
      landDust(fx, s);
      if (cool > 0 || s.airborne || s.x < z.x0 - 20 || s.x > z.x1 + 20) return;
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
  const z = zoneOf(c);
  return sprayer(c, pair(c, K.feat.snowBack, K.feat.snowFront, z.x0, z.x1), 'snow', 7, -30, -34);
};

const hoops: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const si = segIndex(geom, seg);
  // The run sim flies the car through geom.stunts.hoops: ring centres sit exactly there.
  let spots = geom.stunts.hoops.filter((h) => h.segment === si).map((h) => ({ x: h.x, y: h.y }));
  if (!spots.length) spots = [0.4, 0.7].map((f) => ({ x: seg.x0 + c.len * f, y: c.yG - STUNT_ART.hoopCenterUnits * geom.unitPx * 2 }));
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  const hs = spots.map((p) => {
    const back = scene.add.image(p.x, p.y, stuntTexture(scene, K.feat.hoopBack)).setDepth(BACK_DEPTH);
    // The near half is the left half of the texture: draw it in front so the car seems to pass through.
    const front = scene.add.image(p.x, p.y, stuntTexture(scene, K.feat.hoopFront)).setDepth(DEPTH.featureFront);
    return { x: p.x, y: p.y, back, front, pop: 0 };
  });
  let lastX = -Infinity, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) lastX = -Infinity;
      lastT = s.t;
      for (const h of hs) if (lastX < h.x && s.x >= h.x) { fx.burst('sparkle', h.x, h.y, 14); h.pop = 1; }
      lastX = s.x;
      landDust(fx, s);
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
  const si = segIndex(geom, seg);
  const lp = geom.stunts.loops.find((l) => l.segment === si) ?? { x: c.xm, y: c.yG, r: STUNT_GEOM.loopRadius, segment: si };
  // The car rides the INSIDE of the ring: the texture's path radius maps to lp.r, its path bottom to the ground line.
  const k = lp.r / LOOP_TEX.path;
  const oy = LOOP_TEX.ground / LOOP_TEX.h;
  const back = scene.add.image(lp.x, lp.y, stuntTexture(scene, K.feat.loopBack)).setOrigin(0.5, oy).setScale(k).setDepth(BACK_DEPTH);
  const front = scene.add.image(lp.x, lp.y, stuntTexture(scene, K.feat.loopFront)).setOrigin(0.5, oy).setScale(k).setDepth(DEPTH.featureFront);
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let cool = 0, topDone = false, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) topDone = false;
      lastT = s.t;
      const inRing = Math.abs(Math.hypot(s.x - lp.x, s.y - (lp.y - lp.r)) - lp.r) < 30 && s.y < lp.y - 40;
      if (cool <= 0 && inRing) { cool = 0.1; fx.burst('sparkle', s.x, s.y, 2); }
      if (!topDone && inRing && s.y < lp.y - 2 * lp.r + 40) { topDone = true; fx.burst('confetti', lp.x, lp.y - 2 * lp.r - 30, 10); }
      landDust(fx, s);
    },
    update(dt) { cool -= dt; },
    destroy() { back.destroy(); front.destroy(); fx.destroy(); },
  };
};

/** Springy trampoline sunk into the track at geom.stunts.pads: squashes and boings (stars + dust) when the car hits it. */
const bounce: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const si = segIndex(geom, seg);
  const pad = geom.stunts.pads.find((p) => p.segment === si) ?? { x0: seg.x0 + c.len * STUNT_GEOM.padAt, x1: seg.x0 + c.len * STUNT_GEOM.padAt + STUNT_GEOM.padLen, y: c.yG, vy: STUNT_GEOM.padVy, segment: si };
  const w = pad.x1 - pad.x0 + 40, xm = (pad.x0 + pad.x1) / 2, y = pad.y;
  const dome = STUNT_ART.padDomePx;
  const base = scene.add.image(xm, y, stuntTexture(scene, K.feat.padBase)).setOrigin(0.5, 0).setDepth(BACK_DEPTH).setDisplaySize(w, 80 * (w / 192));
  const mat = scene.add.image(xm, y, stuntTexture(scene, K.feat.padMat)).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 1).setDisplaySize(w - 6, dome);
  const arrows = [0, 1].map((i) => scene.add.image(xm + (i ? 34 : -34), y - 120, stuntTexture(scene, K.feat.padArrow)).setScale(1.1).setDepth(BACK_DEPTH + 1));
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let age = 9, fired = false, lastT = -1, clock = 0;
  const squash = (t: number): number => {
    if (t < 0.07) return 1 - 0.7 * (t / 0.07);
    const tau = t - 0.07;
    return 1 - 0.3 * Math.exp(-6 * tau) * Math.cos(20 * tau) + 0.0 * tau;
  };
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6 || s.x < pad.x0 - 30) fired = false;
      lastT = s.t;
      if (!fired && s.x >= pad.x0) {
        fired = true; age = 0;
        fx.burst('sparkle', xm, y - dome, 12); fx.burst('dust', xm, y - 4, 6);
      }
      landDust(fx, s);
    },
    update(dt) {
      clock += dt;
      age += dt;
      const sy = age < STUNT_ART.padSquashSec ? squash(age) : 1;
      mat.setScale((w - 6) / mat.width * (1 + (1 - sy) * 0.12), (dome / mat.height) * sy);
      base.setScale(w / 192, (w / 192) * (0.85 + 0.15 * sy));
      arrows.forEach((a, i) => a.setY(y - 120 - 12 * Math.sin(clock * 5 + i * 1.5)).setAlpha(age < 0.5 ? 0.4 : 0.95));
    },
    destroy() { base.destroy(); mat.destroy(); arrows.forEach((a) => a.destroy()); fx.destroy(); },
  };
};

/** Gap jump: arrow sign before the kicker, warning flags + cones on both lips, puff at take-off, dust on landing. */
const gap: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const si = segIndex(geom, seg);
  const imgs: Phaser.GameObjects.Image[] = [];
  const kick = geom.stunts.kicks.find((k) => k.segment === si);
  if (kick) imgs.push(...placeSpots(scene, [{ kind: 'sign', x: kick.x0 - 60, y: c.yG }]));
  for (const [a, b] of gapsIn(geom, seg)) imgs.push(...placeSpots(scene, gapSpots(geom, a, b)));
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let wasAir = false, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) wasAir = false;
      lastT = s.t;
      if (s.airborne && !wasAir && kick && s.x >= kick.x0) { fx.burst('dust', s.x - 20, s.y, 6); fx.burst('sparkle', s.x, s.y - 30, 6); }
      wasAir = s.airborne;
      landDust(fx, s);
    },
    update(dt) { flutter(imgs, dt); },
    destroy() { imgs.forEach((i) => i.destroy()); fx.destroy(); },
  };
};

/** Hill / dip: a crest flag pair (hill) or caution cones on the rims (dip). Themed props come from the panel (it knows the theme). */
const hillOrDip = (isHill: boolean): BuildFeature => (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const top = geom.ground.top;
  const spots = isHill
    ? [{ kind: 'flag' as const, x: c.xm - 36, y: yOnPolyline(top, c.xm - 36) }, { kind: 'flag' as const, x: c.xm + 56, y: yOnPolyline(top, c.xm + 56), flip: true }]
    : [{ kind: 'cone' as const, x: seg.x0 + c.len * 0.17, y: yOnPolyline(top, seg.x0 + c.len * 0.17) }, { kind: 'cone' as const, x: seg.x1 - c.len * 0.17, y: yOnPolyline(top, seg.x1 - c.len * 0.17) }];
  const imgs = placeSpots(scene, spots);
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let wasAir = false, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) wasAir = false;
      lastT = s.t;
      if (isHill && s.airborne && !wasAir) fx.burst('sparkle', s.x, s.y - 20, 5);
      wasAir = s.airborne;
      landDust(fx, s);
    },
    update(dt) { flutter(imgs, dt); },
    destroy() { imgs.forEach((i) => i.destroy()); fx.destroy(); },
  };
};

/** Whoops: checker on every crest (ground art) plus a small flag on each crest and one starting sign. */
const bumps: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const crests = crestsIn(geom, seg);
  const imgs = placeSpots(scene, [
    { kind: 'sign', x: seg.x0 + c.len * 0.03, y: yOnPolyline(geom.ground.top, seg.x0 + c.len * 0.03) },
    ...crests.map((k, i) => ({ kind: 'flag' as const, x: k.x + (i % 2 ? 22 : -22), y: k.y, flip: i % 2 === 1, scale: 0.62 })),
  ]);
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let wasAir = false, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) wasAir = false;
      lastT = s.t;
      // little pop of confetti each time the car leaves a crest
      if (s.airborne && !wasAir) fx.burst('confetti', s.x, s.y - 30, 5);
      wasAir = s.airborne;
      landDust(fx, s);
    },
    update(dt) { flutter(imgs, dt); },
    destroy() { imgs.forEach((i) => i.destroy()); fx.destroy(); },
  };
};

/** Kicker: arrow sign before the ramp (ramp itself is striped by the ground art), flags on the lip, cones on the drop. */
const kicker: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const k = kickerIn(geom, seg);
  const top = geom.ground.top;
  const lipX = k?.x1 ?? seg.x0 + c.len * 0.6;
  const spots: DecoSpot[] = [
    { kind: 'sign', x: (k?.x0 ?? seg.x0 + c.len * 0.1) - 52, y: yOnPolyline(top, (k?.x0 ?? seg.x0 + c.len * 0.1) - 52) },
    { kind: 'flag', x: lipX - 10, y: yOnPolyline(top, lipX - 10), scale: 0.8 },
    { kind: 'cone', x: lipX + 64, y: yOnPolyline(top, lipX + 64) },
    { kind: 'flag', x: lipX + 118, y: yOnPolyline(top, lipX + 118), flip: true, scale: 0.8 },
  ];
  const imgs = placeSpots(scene, spots);
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let wasAir = false, lastT = -1;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) wasAir = false;
      lastT = s.t;
      if (s.airborne && !wasAir && s.x >= lipX - 60) { fx.burst('dust', s.x - 20, s.y, 6); fx.burst('sparkle', s.x, s.y - 30, 6); fx.burst('streak', s.x - 60, s.y - 20, 2); }
      wasAir = s.airborne;
      landDust(fx, s);
    },
    update(dt) { flutter(imgs, dt); },
    destroy() { imgs.forEach((i) => i.destroy()); fx.destroy(); },
  };
};

/** Flip ramp: round backflip sign before the (purple-striped) curved ramp, star poles on the lip, sparkle trail while the car spins. */
const flip: BuildFeature = (scene, seg, geom, seed) => {
  const c = ctx(scene, seg, geom, seed);
  const si = segIndex(geom, seg);
  const A = STUNT_ART.flip, top = geom.ground.top;
  const k = kickerIn(geom, seg);
  const f = geom.stunts.flips?.find((q) => q.segment === si);
  const lipX = f?.lipX ?? k?.x1 ?? seg.x0 + c.len * 0.6;
  const at = (key: string, x: number, px: number, depth: number): Phaser.GameObjects.Image => {
    const im = scene.add.image(x, yOnPolyline(top, x) + 4, stuntTexture(scene, key)).setOrigin(0.5, 1).setDepth(depth);
    return im.setScale(px / im.height);
  };
  const imgs = [
    at(K.feat.flipSign, seg.x0 + A.signBefore, A.signPx, BACK_DEPTH),
    at(K.feat.flipPole, lipX - 14, A.polePx, BACK_DEPTH),
    at(K.feat.flipPole, lipX + A.poleAfter + 60, A.polePx * 0.8, BACK_DEPTH),
  ];
  const fx = new Fx(scene, DEPTH.featureFront + 1);
  let wasAir = false, lastT = -1, trail = 0;
  return {
    carAt(_u, s) {
      if (s.t < lastT - 1e-6) { wasAir = false; trail = 0; }
      const dt = s.t - lastT; lastT = s.t;
      if (s.airborne && !wasAir && s.x >= lipX - 60) { fx.burst('dust', s.x - 20, s.y, 6); fx.burst('sparkle', s.x, s.y - 30, 8); fx.burst('streak', s.x - 60, s.y - 20, 2); }
      wasAir = s.airborne;
      const spinning = s.airborne && s.spin !== undefined && s.spin < -0.05 && s.spin > -2 * Math.PI + 0.05;
      trail -= dt;
      if (spinning && trail <= 0) { trail = 0.05; fx.burst('sparkle', s.x - 10, s.y - 36, 2); }
      landDust(fx, s);
    },
    update() {},
    destroy() { imgs.forEach((i) => i.destroy()); fx.destroy(); },
  };
};

export const FEATURE_ART_MAP: Record<FeatureId, BuildFeature> = { loop, snow, water, hoops, mud, hill: hillOrDip(true), dip: hillOrDip(false), gap, bounce, bumps, kicker, flip, wire };
