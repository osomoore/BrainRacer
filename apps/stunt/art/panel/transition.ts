/**
 * Transition set dressing: the math transition is the panel's big event. Flag posts mark both ends, a booster strip gets a
 * bright gantry with drifting speed chevrons, a bounce pad gets its trampoline + a dotted launch arc, jump kickers get an
 * dotted launch arc, and a soft spotlight glows behind it all. Everything is built from the registered textures and
 * the geometry's `stunts` (nothing hard-coded to a style); static images + a few tweens, no live Graphics.
 */
import type Phaser from 'phaser';
import { STUNT_ART, STUNT_GEOM } from '../../config';
import { DEPTH } from '../../core/runtime';
import type { PanelGeometry, PathSample } from '../../core/types';
import { BACK_DEPTH, flutterFlags, placeSpots } from '../features/decor';
import { K } from '../textures';
import { stuntTexture } from '../paint/painted';
import { Fx } from './fx';
import { yOnPolyline } from './geom';

type Img = Phaser.GameObjects.Image;

/** Dotted ballistic arc from (x, y) with velocity (vx, vy) (px/s, y down) until it meets the ground (or `maxT`). Pure. */
export function arcDots(x: number, y: number, vx: number, vy: number, ground: (x: number) => number, gravity: number, dt = 0.09, maxT = 3): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let t = dt; t <= maxT; t += dt) {
    const px = x + vx * t, py = y + vy * t + 0.5 * gravity * t * t;
    if (t > 0.2 && py >= ground(px) - 8) break;
    out.push({ x: px, y: py });
  }
  return out;
}

/** x where the transition's ground reaches its end height (the landing ramp's far end). */
export function transitionEndX(geom: PanelGeometry): number | undefined {
  const m = geom.segments.find((s) => s.kind === 'math');
  if (!m) return undefined;
  const y1 = geom.groundY - m.h1 * geom.unitPx, mid = geom.mathLabel?.x ?? (m.x0 + m.x1) / 2;
  const hit = geom.ground.top.find((p) => p.x >= mid && Math.abs(p.y - y1) < 1.5);
  return hit ? Math.min(hit.x, m.x1) : m.x1;
}

interface Pad { x0: number; x1: number; y: number; mat: Img; base: Img; arrows: Img[]; age: number; fired: boolean; cannon?: { ang: number; mx: number; my: number } }

export class TransitionArt {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private imgs: Img[] = [];
  private flags: Img[] = [];
  private pads: Pad[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];
  private texKeys: string[] = [];
  private fx: Fx;
  private lastT = -1;
  private clock = 0;

  constructor(private scene: Phaser.Scene, private id: string, geom: PanelGeometry) {
    this.fx = new Fx(scene, DEPTH.featureFront + 1);
    this.build(geom);
  }

  build(geom: PanelGeometry): void {
    this.clear();
    const s = this.scene, A = STUNT_ART, u = geom.unitPx, top = geom.ground.top;
    const mi = geom.segments.findIndex((m) => m.kind === 'math');
    // Independent panels: a cannon in the entry segment lifts the car up to the start gate.
    for (const p of geom.stunts.pads.filter((q) => q.segment === 0)) {
      this.addCannon(p);
      const at0 = (x: number): number => yOnPolyline(top, x);
      const g0 = STUNT_GEOM.gravity, dot0 = stuntTexture(s, K.fx.flake);
      for (const d of arcDots((p.x0 + p.x1) / 2, p.y - 0.9 * u, p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.cannonVx, -p.vy, at0, g0)) {
        this.imgs.push(s.add.image(d.x, d.y, dot0).setScale(1.15).setAlpha(0.95).setDepth(BACK_DEPTH + 2));
      }
    }
    if (mi < 0) return;
    const m = geom.segments[mi];
    const at = (x: number): number => yOnPolyline(top, x);
    const xEnd = transitionEndX(geom) ?? m.x1;
    const y0 = geom.groundY - m.h0 * u, y1 = geom.groundY - m.h1 * u;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { this.objs.push(o); return o; };

    // soft spotlight behind the transition (baked radial gradient, stretched)
    const gk = `stunt:tglow:${this.id}`;
    const gt = s.textures.createCanvas(gk, 128, 128);
    if (gt) {
      this.texKeys.push(gk);
      const c = gt.getContext(), gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,248,200,0.32)'); gr.addColorStop(0.6, 'rgba(255,248,200,0.1)'); gr.addColorStop(1, 'rgba(255,248,200,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 128, 128); gt.refresh();
      const yTop = Math.min(y0, y1) - 3.6 * u, yBot = Math.max(y0, y1) + 1.2 * u;
      add(s.add.image((m.x0 + xEnd) / 2, (yTop + yBot) / 2, gk).setDisplaySize(xEnd - m.x0 + 700, yBot - yTop + 200).setDepth(DEPTH.backdrop + 4));
    }

    // flag posts at both ends of the transition
    const fs = A.trans.flagPx / A.flagPx;
    this.flags = placeSpots(s, [
      { kind: 'flag', x: m.x0 + 24, y: at(m.x0 + 24), scale: fs },
      { kind: 'flag', x: xEnd - 24, y: y1, scale: fs, flip: true },
    ]);
    this.flags.forEach((f) => f.setDepth(BACK_DEPTH + 1));

    // dotted launch arcs for every launch of the transition
    const g = STUNT_GEOM.gravity, dot = stuntTexture(s, K.fx.flake);
    const arc = (x: number, y: number, vx: number, vy: number): void => {
      for (const p of arcDots(x, y, vx, vy, at, g)) this.imgs.push(s.add.image(p.x, p.y, dot).setScale(1.15).setAlpha(0.95).setDepth(BACK_DEPTH + 2));
    };
    const kicks = geom.stunts.kicks.filter((k) => k.segment === mi);
    const boosts = (geom.stunts.boosts ?? []).filter((b) => b.segment === mi);
    for (const k of kicks) {
      if (k.vx !== undefined && k.vy !== undefined) arc(k.x1, at(k.x1) - 0.4 * u, k.vx, k.vy);
    }

    // booster strip: lime mat on the track, a gantry over it, speed chevrons drifting along it
    for (const b of boosts) {
      const w = b.x1 - b.x0, yT = at((b.x0 + b.x1) / 2), archH = A.trans.archUnits * u;
      this.imgs.push(s.add.image(b.x0, yT - 10, stuntTexture(s, K.trans.boostMat)).setOrigin(0, 0).setDisplaySize(w, 44).setDepth(DEPTH.ground + 3));
      for (const px of [b.x0 + 4, b.x1 - 4]) {
        add(s.add.rectangle(px, yT, 22, archH, 0x1b1b3a).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 2));
        add(s.add.rectangle(px, yT, 10, archH - 6, 0xffd43b).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 3));
      }
      this.imgs.push(s.add.image(b.x0 - 14, yT - archH, stuntTexture(s, K.trans.boostMat)).setOrigin(0, 0.5).setDisplaySize(w + 28, 58).setDepth(BACK_DEPTH + 4));
      const cw = A.trans.chevronPx, n = 3, cy = yT - archH * 0.55;
      for (let i = 0; i < n; i++) {
        const cx = b.x0 + (w * (i + 0.5)) / n - cw / 2;
        const im = s.add.image(cx, cy, stuntTexture(s, K.trans.chevron)).setDisplaySize(cw, cw * (64 / 96)).setDepth(BACK_DEPTH + 3);
        this.imgs.push(im);
        this.tweens.push(s.tweens.add({ targets: im, x: { from: cx - A.trans.chevronDrift * 0.4, to: cx + A.trans.chevronDrift }, alpha: { from: 1, to: 0.05 }, duration: 700, delay: i * 230, repeat: -1 }));
      }
    }

    // bounce pad (trampoline sunk into the track) + arrows along the launch direction
    for (const p of geom.stunts.pads.filter((q) => q.segment === mi)) {
      if (geom.style === 'cannon') { this.addCannon(p); arc((p.x0 + p.x1) / 2, p.y - 0.9 * u, p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.cannonVx, -p.vy); continue; }
      const w = p.x1 - p.x0 + 40, xm = (p.x0 + p.x1) / 2, dome = A.padDomePx;
      const base = s.add.image(xm, p.y, stuntTexture(s, K.feat.padBase)).setOrigin(0.5, 0).setDepth(BACK_DEPTH).setDisplaySize(w, 80 * (w / 192));
      const mat = s.add.image(xm, p.y, stuntTexture(s, K.feat.padMat)).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 1).setDisplaySize(w - 6, dome);
      const ang = Math.atan2(p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.padVx, p.vy);
      const arrows = [0, 1].map((i) => s.add.image(xm + Math.sin(ang) * (130 + i * 78), p.y - Math.cos(ang) * (130 + i * 78), stuntTexture(s, K.feat.padArrow)).setRotation(ang).setScale(1.25).setDepth(BACK_DEPTH + 2));
      this.imgs.push(base, mat, ...arrows);
      this.pads.push({ x0: p.x0, x1: p.x1, y: p.y, mat, base, arrows, age: 9, fired: false });
      arc(xm, p.y - dome - 0.4 * u, p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.padVx, -p.vy);
    }
  }

  /** Cannon on the low side: the car rolls in at the pad start; the barrel points along the launch and recoils with a puff. */
  private addCannon(p: { x0: number; x1: number; y: number; vy: number; vx?: number }): void {
    const s = this.scene, xm = (p.x0 + p.x1) / 2;
    const ang = -Math.atan2(p.vy, p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.cannonVx);
    const base = s.add.image(xm, p.y + 6, stuntTexture(s, K.trans.cannonBase)).setOrigin(0.5, 1).setDepth(BACK_DEPTH + 1);
    const barrel = s.add.image(xm, p.y - 62, stuntTexture(s, K.trans.cannonBarrel)).setOrigin(0.3, 0.5).setRotation(ang).setDepth(BACK_DEPTH + 2);
    const mx = xm + Math.cos(ang) * 150, my = p.y - 62 + Math.sin(ang) * 150;
    this.imgs.push(base, barrel);
    this.pads.push({ x0: p.x0, x1: p.x1, y: p.y, mat: barrel, base, arrows: [], age: 9, fired: false, cannon: { ang, mx, my } });
  }

  /** Every run sample: the bounce pad boings when the car reaches it. */
  carAt(s: PathSample): void {
    if (s.t < this.lastT - 1e-6) for (const p of this.pads) p.fired = false;
    this.lastT = s.t;
    for (const p of this.pads) {
      if (!p.fired && s.x >= p.x0 && s.x <= p.x1 + 200) {
        p.fired = true; p.age = 0;
        if (p.cannon) {
          const { mx, my } = p.cannon;
          this.fx.burst('dust', mx, my, 14); this.fx.burst('sparkle', mx, my, 16);
          continue;
        }
        this.fx.burst('sparkle', (p.x0 + p.x1) / 2, p.y - STUNT_ART.padDomePx, 12); this.fx.burst('dust', (p.x0 + p.x1) / 2, p.y - 4, 6);
      }
    }
  }

  update(dt: number): void {
    this.clock += dt;
    flutterFlags(this.flags, performance.now() / 1000);
    for (const p of this.pads) {
      p.age += dt;
      if (p.cannon) {
        const k = p.age < 0.4 ? 1 + 0.18 * Math.exp(-9 * p.age) * Math.cos(26 * p.age) : 1;
        p.mat.setScale(k, 1 / Math.sqrt(k));
        continue;
      }
      const t = p.age, w = p.x1 - p.x0 + 40, dome = STUNT_ART.padDomePx;
      const sy = t < STUNT_ART.padSquashSec ? (t < 0.07 ? 1 - 0.7 * (t / 0.07) : 1 - 0.3 * Math.exp(-6 * (t - 0.07)) * Math.cos(20 * (t - 0.07))) : 1;
      p.mat.setScale((w - 6) / p.mat.width * (1 + (1 - sy) * 0.12), (dome / p.mat.height) * sy);
      p.arrows.forEach((a, i) => a.setAlpha(t < 0.5 ? 0.4 : 0.75 + 0.25 * Math.sin(this.clock * 6 + i * 1.5)));
    }
  }

  private clear(): void {
    this.tweens.forEach((t) => t.remove()); this.tweens = [];
    for (const o of [...this.objs, ...this.imgs, ...this.flags]) o.destroy();
    this.objs = []; this.imgs = []; this.flags = []; this.pads = [];
    for (const k of this.texKeys) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
    this.texKeys = [];
  }

  destroy(): void { this.clear(); this.fx.destroy(); }
}
