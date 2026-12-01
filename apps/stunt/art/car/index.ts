/**
 * StuntCar: a Race Shop side rig at ONE world scale for every body and part (`STUNT_CAR.worldScale`), posed along the run path, and able to break into
 * toy-like debris (bounce, roll, poof) and pop back together. Debris uses its own tiny kinematics (math.ts).
 */
import Phaser from 'phaser';
import type { CreateStuntCar, StuntCar, StuntCarOptions } from '../../core/runtime';
import { DEPTH } from '../../core/runtime';
import type { PathSample } from '../../core/types';
import { STUNT_CAR } from '../../config';
import { buildRig } from '../../../workshop/art';
import { skipPaintedArt, startPaintedArt } from '../../../workshop/art/paint/painted';
import { CATALOGS } from '../../../workshop/content';
import type { ModelRig } from '../../../workshop/core/runtime';
import type { Model } from '../../../workshop/core/types';
import { defaultModel } from '../../../workshop/logic/stats';
import { puffTexture } from '../../../workshop/run/common/fx';
import { carDims, type CarDims } from './dims';
import { type PieceKind, type PieceState, kindOfAspect, launchFor, mulberry32, spinDelta, stepPiece, unwrapAngle } from './math';

/**
 * Painted Race Shop bodies exist only for a few (body, paint) pairs and their silhouettes predate the current code
 * shapes, so changing paint swapped the painted sports car for the code-drawn one (a different-looking car). The
 * stunt car always uses the code-drawn body, so every vehicle keeps its shape under every paint.
 */
export const isRaceBodyKey = (key: string): boolean => key.startsWith('ws:r:body:');
skipPaintedArt(isRaceBodyKey);

const STAR_KEY = 'stunt_car_star'; // internal fx texture (not a paintable registry job)
type Img = Phaser.GameObjects.Image;

interface Piece {
  spr: Img;
  st: PieceState;
  /** Offset from the simulated centre to the sprite origin (world px at spawn) and the spawn rotation. */
  dx: number; dy: number; rot0: number;
  baseScaleX: number; baseScaleY: number;
  endAt: number;
  dying: boolean;
}

function mergeModel(model: Record<string, string>): Model {
  return { ...defaultModel(CATALOGS.race), ...model };
}

function starTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(STAR_KEY)) return STAR_KEY;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 7 : 16;
    pts.push(new Phaser.Math.Vector2(18 + Math.cos(a) * r, 18 + Math.sin(a) * r));
  }
  g.fillStyle(0xffd93b, 1).fillPoints(pts, true);
  g.lineStyle(3, 0x1b1b3a, 1).strokePoints(pts, true);
  g.generateTexture(STAR_KEY, 36, 36);
  g.destroy();
  return STAR_KEY;
}

class Car implements StuntCar {
  readonly root: Phaser.GameObjects.Container;
  private rig: ModelRig;
  private model: Model;
  private fit = STUNT_CAR.worldScale;
  /** Real size of the current model in world px (body only: extras reach beyond it). */
  dims: CarDims;
  private readonly depth: number;
  private wheels: Phaser.GameObjects.Container[] = [];
  private wheelR = 20;
  private spin = 0;
  private angle = 0;
  private lastX: number | null = null;
  private wasAir = false;
  private anim: 'idle' | 'drive' | 'happy' = 'idle';
  private pieces: Piece[] = [];
  private floorY = 0;
  private age = 0;
  private broken = false;
  private scatterDone: (() => void) | null = null;
  private seed = 1;
  private dead = false;
  private readonly squash = { k: 0 };

  constructor(private readonly scene: Phaser.Scene, opts: StuntCarOptions) {
    void startPaintedArt();
    this.depth = opts.depth ?? DEPTH.car;
    this.model = mergeModel(opts.model);
    this.dims = carDims(this.model);
    this.rig = buildRig(scene, 'race', this.model, 'side');
    this.root = scene.add.container(0, 0).setDepth(this.depth);
    this.root.add(this.rig.root);
    this.refit();
    this.rig.play('idle');
    scene.events.on('update', this.tick, this);
    scene.events.on('postupdate', this.applySpin, this);
    scene.events.once('shutdown', this.destroy, this);
  }

  // ------------------------------------------------------------------ pose

  private refit(): void {
    this.fit = STUNT_CAR.worldScale;
    this.dims = carDims(this.model);
    this.rig.root.setScale(this.fit);
    this.squash.k = 0;
    this.wheels = [];
    for (const g of this.rig.parts.wheels ?? []) {
      const par = (g as Img).parentContainer;
      if (par && !this.wheels.includes(par)) this.wheels.push(par);
    }
    const w = (this.rig.parts.wheels?.[0] ?? null) as Img | null;
    if (w) this.wheelR = Math.max(4, Math.min(this.worldSize(w).w, this.worldSize(w).h) / 2);
  }

  private worldSize(img: Img): { w: number; h: number } {
    const m = img.getWorldTransformMatrix();
    return { w: img.width * Math.hypot(m.a, m.b), h: img.height * Math.hypot(m.c, m.d) };
  }

  private applySpin(): void {
    if (this.dead) return;
    for (const w of this.wheels) w.rotation = this.spin;
  }

  private setAnim(a: 'idle' | 'drive' | 'happy'): void {
    if (this.anim === a) return;
    this.anim = a;
    this.rig.play(a);
  }

  private applySquash(): void {
    const q = STUNT_CAR.landSquash, k = this.squash.k;
    this.rig.root.setScale(this.fit * (1 + (q.sx - 1) * k), this.fit * (1 + (q.sy - 1) * k));
  }

  park(x: number, y: number): void {
    this.clearDebris();
    this.scene.tweens.killTweensOf(this.squash);
    this.scene.tweens.killTweensOf(this.rig.root);
    this.squash.k = 0;
    this.rig.root.setScale(this.fit);
    this.root.setPosition(x, y).setRotation(0).setVisible(true).setAlpha(1);
    this.rig.root.setVisible(true);
    this.angle = 0; this.spin = 0; this.lastX = null; this.wasAir = false;
    this.anim = 'happy'; // force the restart
    this.setAnim('idle');
    this.applySpin();
  }

  pose(s: PathSample): void {
    if (this.broken || this.dead) return;
    this.angle = unwrapAngle(this.angle, s.angle);
    const spin = s.spin ?? 0, c = this.dims.height / 2;
    // Flip ramp: extra backflip rotation about the body's middle (the root origin is the wheel contact point).
    const phi = this.angle + spin;
    this.root.setPosition(s.x + c * (Math.sin(this.angle) - Math.sin(phi)), s.y + c * (Math.cos(phi) - Math.cos(this.angle)));
    this.root.setRotation(this.angle + spin);
    if (this.lastX !== null) this.spin += spinDelta(s.x - this.lastX, this.wheelR);
    this.lastX = s.x;
    if (this.wasAir && !s.airborne) this.land();
    this.wasAir = s.airborne;
    this.setAnim('drive');
    this.applySpin();
  }

  private land(): void {
    const q = STUNT_CAR.landSquash;
    this.scene.tweens.killTweensOf(this.squash);
    this.squash.k = 0;
    this.scene.tweens.add({ targets: this.squash, k: 1, duration: q.ms, yoyo: true, ease: 'Quad.easeOut', onUpdate: () => this.applySquash(), onComplete: () => { this.squash.k = 0; this.applySquash(); } });
  }

  // ------------------------------------------------------------------ crash

  private collect(): { img: Img; kind: PieceKind }[] {
    const aspectOf = new Map<Phaser.GameObjects.GameObject, string>();
    const order = ['wheels', 'springs', 'bumpers', 'engine', 'extra', 'body', 'paint', 'shape'];
    for (const a of order) for (const g of this.rig.parts[a] ?? []) if (!aspectOf.has(g)) aspectOf.set(g, a);
    const out: { img: Img; kind: PieceKind }[] = [];
    const visit = (o: Phaser.GameObjects.GameObject): void => {
      if (o instanceof Phaser.GameObjects.Container) { if (o.visible) for (const c of o.list) visit(c); return; }
      if (!(o instanceof Phaser.GameObjects.Image) || !o.visible || o.alpha <= 0) return;
      let p: Phaser.GameObjects.Container | null = o.parentContainer;
      while (p) { if (!p.visible) return; p = p.parentContainer; }
      out.push({ img: o, kind: kindOfAspect(aspectOf.get(o)) });
    };
    visit(this.rig.root);
    return out;
  }

  scatter(vx: number, vy: number, floorY: number): Promise<void> {
    this.clearDebris();
    this.floorY = floorY;
    this.age = 0;
    this.seed += 1;
    const rnd = mulberry32(this.seed * 7919 + Math.round(vx));
    const src = this.collect();
    // Centres of every piece first (needs the visible rig's current transforms).
    const infos = src.map(({ img, kind }) => {
      const m = img.getWorldTransformMatrix();
      const d = m.decomposeMatrix() as { translateX: number; translateY: number; rotation: number; scaleX: number; scaleY: number };
      const b = img.getBounds();
      return { img, kind, d, cx: b.centerX, cy: b.centerY, w: img.width * Math.abs(d.scaleX), h: img.height * Math.abs(d.scaleY) };
    });
    const xs = infos.map((i) => i.cx);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const bodyI = infos.find((i) => i.kind === 'body') ?? infos[0];
    for (const [idx, i] of infos.entries()) {
      const along = maxX > minX ? ((i.cx - minX) / (maxX - minX)) * 2 - 1 : 0;
      const l = launchFor(i.kind, along, { vx, vy }, rnd);
      const R = i.kind === 'wheel' ? Math.max(4, Math.min(i.w, i.h) / 2) : Math.max(4, 0.5 * Math.min(i.w, i.h) + 0.08 * Math.max(i.w, i.h));
      const r0 = Math.max(1, Math.min(R, floorY - i.cy));
      const spr = this.scene.add.image(i.d.translateX, i.d.translateY, i.img.texture.key, i.img.frame.name)
        .setOrigin(i.img.originX, i.img.originY).setFlip(i.img.flipX, i.img.flipY)
        .setRotation(i.d.rotation).setScale(i.d.scaleX, i.d.scaleY).setDepth(this.depth + 5 + idx * 0.001).setAlpha(i.img.alpha);
      if (i.img.isTinted) spr.setTint(i.img.tintTopLeft, i.img.tintTopRight, i.img.tintBottomLeft, i.img.tintBottomRight);
      this.pieces.push({
        spr, dx: i.d.translateX - i.cx, dy: i.d.translateY - i.cy, rot0: i.d.rotation,
        baseScaleX: i.d.scaleX, baseScaleY: i.d.scaleY,
        st: { x: i.cx, y: i.cy, vx: l.vx, vy: l.vy, rot: i.d.rotation, vr: l.roll ? l.vx / R : l.vr, r: r0, R, bounce: l.bounce, roll: l.roll },
        endAt: STUNT_CAR.debrisLife + rnd() * STUNT_CAR.lifeStagger * infos.length * 0.5, dying: false,
      });
    }
    this.broken = true;
    this.rig.root.setVisible(false);
    this.spawnSparks(bodyI?.cx ?? this.root.x, bodyI?.cy ?? this.root.y, rnd);
    if (!this.pieces.length) return Promise.resolve();
    return new Promise<void>((res) => { this.scatterDone = res; });
  }

  private spawnSparks(x: number, y: number, rnd: () => number): void {
    const key = starTexture(this.scene);
    for (let i = 0; i < STUNT_CAR.sparkCount; i++) {
      const a = -Math.PI / 2 + (i - (STUNT_CAR.sparkCount - 1) / 2) * 0.7 + (rnd() - 0.5) * 0.3, dist = 70 + rnd() * 50;
      const s = this.scene.add.image(x, y, key).setDepth(this.depth + 10).setScale(0.3).setAngle(rnd() * 60);
      this.scene.tweens.add({ targets: s, x: x + Math.cos(a) * dist, y: y + Math.sin(a) * dist, scale: 1, alpha: 0, angle: s.angle + 120,
        duration: STUNT_CAR.sparkMs, ease: 'Quad.easeOut', onComplete: () => s.destroy() });
    }
  }

  private puff(x: number, y: number, size: number, ms: number): void {
    const p = this.scene.add.image(x, y, puffTexture(this.scene)).setDepth(this.depth + 8).setScale(size / 64 * 0.5).setAlpha(0.95);
    this.scene.tweens.add({ targets: p, scale: size / 64 * 1.6, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
  }

  private tick(_t: number, dtMs: number): void {
    if (this.dead || !this.pieces.length) return;
    const dt = Math.min(dtMs, 50) / 1000;
    this.age += dt;
    for (const p of this.pieces) {
      if (p.dying) continue;
      stepPiece(p.st, dt, this.floorY);
      const da = p.st.rot - p.rot0, c = Math.cos(da), s = Math.sin(da);
      p.spr.setPosition(p.st.x + p.dx * c - p.dy * s, p.st.y + p.dx * s + p.dy * c).setRotation(p.st.rot);
      if (this.age >= p.endAt) this.poof(p);
    }
  }

  private poof(p: Piece): void {
    p.dying = true;
    this.puff(p.st.x, p.st.y, Math.max(70, p.st.R * 3), STUNT_CAR.poofMs + 120);
    this.scene.tweens.add({
      targets: p.spr, scaleX: p.baseScaleX * 0.05, scaleY: p.baseScaleY * 0.05, alpha: 0, duration: STUNT_CAR.poofMs, ease: 'Back.easeIn',
      onComplete: () => { p.spr.destroy(); this.pieces = this.pieces.filter((q) => q !== p); this.checkDone(); },
    });
  }

  private checkDone(): void {
    if (this.pieces.length) return;
    const done = this.scatterDone;
    this.scatterDone = null;
    done?.();
  }

  private clearDebris(): void {
    for (const p of this.pieces) { this.scene.tweens.killTweensOf(p.spr); p.spr.destroy(); }
    this.pieces = [];
    this.checkDone();
  }

  // ------------------------------------------------------------------ comeback and cheers

  reassemble(x: number, y: number): Promise<void> {
    this.clearDebris();
    this.broken = false;
    this.park(x, y);
    this.rig.root.setScale(this.fit * 0.1);
    this.puff(x, y - this.dims.height / 2, this.dims.height * 2.4, STUNT_CAR.reassemblePuffMs * 2);
    return new Promise<void>((res) => {
      this.scene.tweens.add({
        targets: this.rig.root, scaleX: this.fit, scaleY: this.fit, delay: STUNT_CAR.reassemblePuffMs * 0.4,
        duration: STUNT_CAR.reassembleMs, ease: 'Back.easeOut', onComplete: () => res(),
      });
    });
  }

  celebrate(): void {
    this.setAnim('happy');
  }

  setModel(model: Record<string, string>): void {
    this.model = mergeModel(model);
    this.rig.setModel(this.model);
    this.refit();
    this.anim = 'happy';
    this.setAnim('idle');
    this.applySpin();
    if (this.broken) this.rig.root.setVisible(false);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.scene.events.off('update', this.tick, this);
    this.scene.events.off('postupdate', this.applySpin, this);
    this.scene.events.off('shutdown', this.destroy, this);
    for (const p of this.pieces) p.spr.destroy();
    this.pieces = [];
    this.scatterDone?.();
    this.scatterDone = null;
    this.scene.tweens.killTweensOf(this.squash);
    this.rig.destroy();
    this.root.destroy();
  }
}

export const createStuntCar: CreateStuntCar = (scene, opts) => new Car(scene, opts);
