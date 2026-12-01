/**
 * Water and mud pools: the track dips (logic/features.ts, `geom.stunts.pools`) and the liquid FILLS the dip, from the
 * pool floor up to the surface line level with the track around it, clipped to the ground profile. The body is one baked
 * canvas drawn in front of the car (DEPTH.featureFront), so the car looks half submerged. Water is translucent with a
 * scrolling wave strip and ripples; mud is glossy and nearly opaque with bubbles. Splashes/splats when the car enters,
 * leaves, drives through or lands in it. Textures: K.feat.waterBody / waterWave / mudBody (registry jobs).
 */
import Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { DEPTH, type BuildFeature, type FeatureView } from '../../core/runtime';
import type { PanelGeometry, PathSample } from '../../core/types';
import { onStuntPainted, stuntSource, stuntTexture } from '../paint/painted';
import { Fx } from '../panel/fx';
import { clipPolyline } from '../panel/geom';
import { K } from '../textures';
import { landDust } from './dust';

type Pool = PanelGeometry['stunts']['pools'][number];
let nextId = 1;

/** Flat-floor x range of a pool (where the ground is at floor depth), read from the ground profile. */
export function poolFloor(geom: PanelGeometry, pool: Pool): { xa: number; xb: number } {
  const deep = clipPolyline(geom.ground.top, pool.x0, pool.x1).filter((p) => p.y >= pool.floorY - 1);
  return deep.length ? { xa: deep[0].x, xb: deep[deep.length - 1].x } : { xa: (pool.x0 + pool.x1) / 2 - 1, xb: (pool.x0 + pool.x1) / 2 + 1 };
}

/** Bake the liquid body: region between the surface line and the ground profile, tile + depth gradient + surface line. */
function bakeBody(scene: Phaser.Scene, key: string, geom: PanelGeometry, pool: Pool, water: boolean): { x: number; y: number } | undefined {
  const pts = clipPolyline(geom.ground.top, pool.x0, pool.x1);
  const yMax = Math.max(pool.floorY, ...pts.map((p) => p.y)) + 4, yTop = pool.surfaceY - 8;
  const w = Math.ceil(pool.x1 - pool.x0), h = Math.ceil(yMax - yTop);
  if (w <= 0 || h <= 0) return undefined;
  const tex = scene.textures.exists(key) ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture) : scene.textures.createCanvas(key, w, h);
  if (!tex) return undefined;
  const g = tex.getContext();
  g.clearRect(0, 0, w, h);
  g.save();
  g.translate(-pool.x0, -yTop);
  g.beginPath(); g.moveTo(pool.x0, pool.surfaceY); g.lineTo(pool.x1, pool.surfaceY);
  for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i].x, pts[i].y + 3);
  g.closePath(); g.clip();
  g.globalAlpha = water ? STUNT_ART.pool.waterAlpha : STUNT_ART.pool.mudAlpha;
  g.fillStyle = g.createPattern(stuntSource(scene, water ? K.feat.waterBody : K.feat.mudBody), 'repeat') ?? (water ? '#3498eb' : '#58301a');
  g.fillRect(pool.x0, yTop, w, h);
  g.globalAlpha = 1;
  const gr = g.createLinearGradient(0, pool.surfaceY, 0, yMax);
  const stops: [number, string][] = water ? [[0, 'rgba(170,225,255,0.22)'], [1, 'rgba(6,50,160,0.45)']] : [[0, 'rgba(255,225,180,0.14)'], [1, 'rgba(30,14,4,0.45)']];
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr; g.fillRect(pool.x0, yTop, w, h);
  g.restore();
  // surface line (the liquid's top edge, level with the track): bright for water, glossy for mud
  g.save(); g.translate(-pool.x0, -yTop); g.lineCap = 'round';
  g.beginPath(); g.moveTo(pool.x0, pool.surfaceY + 1); g.lineTo(pool.x1, pool.surfaceY + 1);
  g.lineWidth = 8; g.strokeStyle = water ? 'rgba(27,27,58,0.35)' : 'rgba(27,27,58,0.55)'; g.stroke();
  g.lineWidth = 5; g.strokeStyle = water ? '#f2fbff' : '#c28a5a'; g.stroke();
  g.lineWidth = 2; g.strokeStyle = water ? '#ffffff' : '#f0c9a0'; g.beginPath(); g.moveTo(pool.x0 + 12, pool.surfaceY - 0.5); g.lineTo(pool.x1 - 12, pool.surfaceY - 0.5); g.stroke();
  g.restore();
  tex.refresh();
  return { x: pool.x0, y: yTop };
}

const noopView = (fx: Fx): FeatureView => ({ carAt(_u, s) { landDust(fx, s); }, update() {}, destroy() { fx.destroy(); } });

function poolFeature(want: 'water' | 'mud'): BuildFeature {
  return (scene, seg, geom, _seed, theme) => {
    // The Splash (water) is dressed as mud on some themes (STUNT_ART.bigSplash.mudThemes).
    const kind = want === 'water' && theme && STUNT_ART.bigSplash.mudThemes.includes(theme) ? 'mud' : want;
    const A = STUNT_ART.pool, fx = new Fx(scene, DEPTH.featureFront + 1);
    const si = geom.segments.indexOf(seg);
    const pool = geom.stunts.pools.find((p) => p.segment === si);
    if (!pool) return noopView(fx);
    const id = nextId++, key = `stunt:pool:${id}`, water = kind === 'water';
    const { xa, xb } = poolFloor(geom, pool);
    const at = bakeBody(scene, key, geom, pool, water);
    const body = at ? scene.add.image(at.x, at.y, key).setOrigin(0, 0).setDepth(DEPTH.featureFront) : undefined;
    // Scrolling wave strip just under the surface, only over the deep part so it never pokes onto the shore.
    const wx0 = pool.x0 + (xa - pool.x0) * A.waveInset, wx1 = pool.x1 - (pool.x1 - xb) * A.waveInset;
    const wave = water && wx1 > wx0 + 20
      ? scene.add.tileSprite(wx0, pool.surfaceY + 5, wx1 - wx0, 24, stuntTexture(scene, K.feat.waterWave)).setOrigin(0, 0).setDepth(DEPTH.featureFront + 1).setAlpha(0.85)
      : undefined;
    const ringKey = stuntTexture(scene, K.fx.ring);
    const rings = Array.from({ length: 8 }, () => scene.add.image(0, 0, ringKey).setVisible(false).setDepth(DEPTH.featureFront + 1).setTint(water ? 0x8fd0ff : 0xb07848));
    const ages = rings.map(() => 1);
    let nextRing = 0;
    const ripple = (x: number, big: number, delay = 0): void => {
      rings[nextRing].setPosition(x, pool.surfaceY + 3).setData('big', big); ages[nextRing] = -delay / 0.6; nextRing = (nextRing + 1) % rings.length;
    };
    // Mud bubbles: slow pulsing rings that pop on the surface.
    const bubbles = !water ? Array.from({ length: A.mudBubbles }, (_, i) => ({
      im: scene.add.image(xa + ((xb - xa) * (i + 0.5)) / A.mudBubbles, pool.surfaceY + 4, ringKey).setDepth(DEPTH.featureFront + 1).setTint(0xe6bf92).setVisible(false),
      phase: i * 0.37,
    })) : [];
    const paintedUnsub = onStuntPainted(() => { bakeBody(scene, key, geom, pool, water); });

    // REALLY big splash when the car crosses the entry edge: a tall plume column, lots of droplets and ring waves.
    const B = STUNT_ART.bigSplash, entryX = pool.entryX ?? pool.x0 + (pool.x1 - pool.x0) * 0.2;
    const dropKey = stuntTexture(scene, water ? K.fx.drop : K.fx.blob);
    const columns = [-1, 0, 1].map(() => scene.add.image(0, 0, dropKey).setOrigin(0.5, 1).setVisible(false).setDepth(DEPTH.featureFront + 2).setTint(water ? 0xcdeaff : 0x6b3f22));
    const colAge = [9, 9, 9];
    const bigSplash = (x: number): void => {
      const y = pool.surfaceY - 2;
      fx.burst(water ? 'plume' : 'mudplume', x, y, B.drops);
      fx.burst(water ? 'splash' : 'splat', x + 30, y, 40);
      fx.burst(water ? 'sparkle' : 'bubble', x, y - 40, 8);
      for (let i = 0; i < B.rings; i++) ripple(x + (i - 1) * 40, 2.2 + i * 0.5, i * B.ringGap);
      columns.forEach((c, i) => { c.setPosition(x + (i - 1) * 46, y + 6); colAge[i] = -i * 0.05; });
    };
    let inside = false, bigDone = false, lastX = -Infinity, lastT = -1, cool = 0, rcool = 0, clock = 0;
    const splash = (x: number, n: number, y = pool.surfaceY - 2): void => {
      fx.burst(water ? 'splash' : 'splat', x, y, n);
      if (water) fx.burst('sparkle', x, y - 10, 2);
    };
    return {
      carAt(_u, s: PathSample) {
        if (s.t < lastT - 1e-6) { inside = false; cool = 0; bigDone = false; lastX = -Infinity; }
        lastT = s.t;
        if (!bigDone && lastX < entryX && s.x >= entryX) { bigDone = true; bigSplash(entryX + 20); }
        lastX = s.x;
        const now = s.x >= pool.x0 && s.x <= pool.x1 && s.y > pool.surfaceY + 10;
        if (now && !inside && !bigDone) { splash(s.x + 30, water ? A.waterEntryDrops : 16); ripple(s.x, 1); }
        else if (!now && inside && s.x >= pool.x0) { splash(s.x - 10, 12); ripple(s.x, 1); }
        else if (now && s.land && s.land > 0.1) { splash(s.x, 12 + Math.round(s.land * 10)); ripple(s.x, 1.4); }
        inside = now;
        if (now && cool <= 0 && !s.airborne) {
          cool = A.splashEvery;
          fx.burst(water ? 'splash' : 'splat', s.x + 45, pool.surfaceY - 2, 3);
          if (!water) fx.burst('bubble', s.x - 20, pool.surfaceY + 6, 1);
        }
        if (water && now && rcool <= 0) { rcool = A.rippleEvery; ripple(s.x - 20, 1); }
        if (!(s.x >= pool.x0 - 30 && s.x <= pool.x1 + 30)) landDust(fx, s);
      },
      update(dt) {
        clock += dt; cool -= dt; rcool -= dt;
        if (wave) wave.tilePositionX += A.waveSpeed * dt;
        columns.forEach((c, i) => {
          colAge[i] += dt;
          const k = colAge[i] / 0.8;
          if (k < 0 || k >= 1) { c.setVisible(false); return; }
          const rise = Math.sin(Math.PI * Math.min(1, k * 1.1));
          c.setVisible(true).setAlpha(0.9 * (1 - k * k)).setDisplaySize((i === 1 ? 70 : 46) * (0.7 + 0.5 * k), B.plumePx * rise * (i === 1 ? 1 : 0.65));
        });
        rings.forEach((r, i) => {
          if (ages[i] < 0) { ages[i] = Math.min(0, ages[i] + dt / 0.6); r.setVisible(false); if (ages[i] === 0) ages[i] = 1e-4; return; }
          if (ages[i] >= 1) { r.setVisible(false); return; }
          ages[i] = Math.min(1, ages[i] + dt / 0.6);
          const big = (r.getData('big') as number | undefined) ?? 1;
          r.setVisible(true).setScale((0.5 + ages[i] * 1.6) * big, (0.4 + ages[i] * 0.6) * big).setAlpha(1 - ages[i]);
        });
        bubbles.forEach((b) => {
          const k = ((clock * 0.45 + b.phase) % 1);
          b.im.setVisible(true).setScale(0.12 + k * 0.28, 0.07 + k * 0.14).setAlpha(k < 0.85 ? 0.85 : (1 - k) / 0.15 * 0.85);
        });
      },
      destroy() {
        paintedUnsub();
        body?.destroy(); wave?.destroy(); columns.forEach((c) => c.destroy()); rings.forEach((r) => r.destroy()); bubbles.forEach((b) => b.im.destroy()); fx.destroy();
        if (scene.textures.exists(key)) scene.textures.remove(key);
      },
    };
  };
}

export const water = poolFeature('water');
export const mud = poolFeature('mud');
