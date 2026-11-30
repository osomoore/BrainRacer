/** PanelView implementation: ground + walls + ruler + opening + ramp label, all baked; counter-scaled text on top. */
import Phaser from 'phaser';
import { STUNT, STUNT_ART } from '../../config';
import { DEPTH, type BuildPanel, type PanelView } from '../../core/runtime';
import type { Panel, PanelGeometry, PathSample } from '../../core/types';
import { K } from '../textures';
import { onStuntPainted, startStuntPaint, stuntTexture } from '../paint/painted';
import { buildHillDecor, flutterFlags, gapSpots, gapsIn, placeSpots } from '../features/decor';
import { Fx } from './fx';
import { clipPolyline } from './geom';
import { GroundArt, drawnTop } from './ground';
import { labelScale, layoutLabels } from './labels';
import { WallArt, ensureWallTextures } from './walls';

type Text = Phaser.GameObjects.Text;
const A = STUNT_ART, C = A.col;
let nextId = 1;

const minus = (s: string): string => s.replace(/-/g, '−');

function defaultRampLabel(p: Panel): string {
  const { op, operand } = p.problem.eq;
  const sign = op === '+' ? '+' : '−';
  if (p.problem.ask === 'operator') return `? ${operand}`;
  if (p.problem.ask === 'operand') return `${sign} ?`;
  return `${sign}${operand}`;
}

class PanelViewImpl implements PanelView {
  private id = `p${nextId++}`;
  private ground: GroundArt;
  private entry: WallArt;
  private exit: WallArt;
  private fx: Fx;
  private lintel: Phaser.GameObjects.Image;
  private sill: Phaser.GameObjects.Image;
  private decor: { destroy(): void }[] = [];
  private flags: Phaser.GameObjects.Image[] = [];
  private bunting: Phaser.GameObjects.Image[] = [];
  private streakCool = 0;
  private lastCarT = -1;
  private glow: Phaser.GameObjects.Image;
  private rampGlow?: Phaser.GameObjects.Image;
  private rampGlowKey = '';
  private entryLabels: Text[] = [];
  private exitLabels: Text[] = [];
  private openBadge: Phaser.GameObjects.Container;
  private openPlate: Phaser.GameObjects.NineSlice;
  private openText: Text;
  private openTail: Phaser.GameObjects.Image;
  private rampBadge: Phaser.GameObjects.Container;
  private rampPlate: Phaser.GameObjects.NineSlice;
  private rampText: Text;
  private zoom = 1;
  private focus: 'opening' | 'ramp' | 'none' = 'none';
  private target: number;
  private cur: number;
  private slideFrom: number;
  private slideT = 1;
  private shakeT = 0;
  private phase = 0;
  private dirty = false;
  private unsub: () => void;

  constructor(private scene: Phaser.Scene, readonly panel: Panel, private geom: PanelGeometry, private maxHeight: number) {
    ensureWallTextures(scene);
    const p = panel.problem;
    const init = p.ask === 'result' && p.initial.kind === 'number' ? p.initial.value : p.eq.result;
    this.target = this.cur = this.slideFrom = Phaser.Math.Clamp(init, 0, maxHeight);

    this.ground = new GroundArt(scene, this.id);
    this.ground.build(geom);
    this.entry = new WallArt(scene, this.id, geom, maxHeight, 'entry');
    this.entry.setOpeningY(geom.groundY - Phaser.Math.Clamp(p.eq.start, 0, maxHeight) * geom.unitPx);
    this.exit = new WallArt(scene, this.id, geom, maxHeight, 'exit');
    this.fx = new Fx(scene);

    this.lintel = scene.add.image(0, 0, stuntTexture(scene, K.opening.frame)).setDepth(DEPTH.wall + 1);
    this.sill = scene.add.image(0, 0, stuntTexture(scene, K.opening.frame)).setDepth(DEPTH.wall + 1);
    this.buildDecor();
    this.buildBunting();
    this.glow = scene.add.image(0, 0, stuntTexture(scene, K.opening.glow)).setDepth(DEPTH.wall + 3).setAlpha(0);

    for (let k = 0; k <= maxHeight; k++) {
      this.entryLabels.push(this.mkLabel().setOrigin(1, 0.5));
      this.exitLabels.push(this.mkLabel().setOrigin(0, 0.5));
    }

    // opening number badge
    const ob = scene.add.container(0, 0).setDepth(DEPTH.wall + 4);
    this.openPlate = scene.add.nineslice(0, 0, stuntTexture(scene, K.badge.opening), undefined, 120, 100, 32, 32, 32, 32);
    this.openText = this.mkText(A.openingFontPx, C.badgeText, 8, '#ffffff');
    this.openTail = scene.add.image(0, 0, stuntTexture(scene, K.badge.tail)).setDisplaySize(40, 32);
    ob.add([this.openPlate, this.openTail, this.openText]);
    this.openBadge = ob;

    // ramp label
    const rb = scene.add.container(0, 0).setDepth(DEPTH.wall + 4);
    this.rampPlate = scene.add.nineslice(0, 0, stuntTexture(scene, K.badge.plate), undefined, 120, 100, 32, 32, 32, 32).setOrigin(0.5, 1);
    this.rampText = this.mkText(A.rampFontPx, C.badgeText, 8, '#ffffff');
    rb.add([this.rampPlate, this.rampText]);
    this.rampBadge = rb;
    this.setRampLabel(defaultRampLabel(panel));

    this.buildRampGlow();
    this.applyOpening();
    this.layout();
    this.unsub = onStuntPainted(() => { this.dirty = true; });
    void startStuntPaint();
  }

  // ---------------------------------------------------------------- helpers

  private yOf(h: number): number { return this.geom.groundY - h * this.geom.unitPx; }

  private mkText(size: number, color: string, stroke = 10, strokeColor: string = C.labelStroke): Text {
    return this.scene.add.text(0, 0, '', {
      fontFamily: A.fontFamily, fontStyle: 'bold', fontSize: `${size}px`, color, stroke: strokeColor, strokeThickness: stroke, resolution: A.textResolution,
    }).setOrigin(0.5);
  }
  private mkLabel(): Text { return this.mkText(A.fontPx, C.label, 10).setDepth(DEPTH.wall + 2).setVisible(false); }

  // ---------------------------------------------------------------- opening

  setOpening(height: number): void {
    const h = Phaser.Math.Clamp(Math.round(height), 0, this.maxHeight);
    if (h === this.target) return;
    this.slideFrom = this.cur; this.target = h; this.slideT = 0;
    this.layoutRuler();
    this.applyOpening();
  }

  private applyOpening(): void {
    const L = this.exit.layout, floorY = this.yOf(this.cur), shake = this.shakeOffset();
    this.exit.setOpeningY(floorY);
    for (const im of this.exit.images) im.x = L.x + shake;
    // Thin gate bars: the clear gap between them is exactly the opening (one number tall).
    const bar = A.gateBarPx, cx = L.x + L.w / 2 + shake, ceilY = floorY - this.geom.openingPx;
    this.sill.setPosition(cx, floorY + bar / 2).setDisplaySize(L.w + 24, bar);
    this.lintel.setPosition(cx, ceilY - bar / 2).setDisplaySize(L.w + 24, bar);
    this.glow.setPosition(cx, floorY - this.geom.openingPx / 2).setDisplaySize(L.w + 70, this.geom.openingPx + 2 * bar + 44);
    this.layoutOpenBadge();
  }

  private shakeOffset(): number {
    if (this.shakeT <= 0) return 0;
    const k = this.shakeT / A.wobbleSec;
    return Math.sin(k * 38) * A.wobbleAmpPx * k;
  }

  // ---------------------------------------------------------------- labels / zoom

  setZoom(zoom: number): void {
    if (Math.abs(zoom - this.zoom) < 1e-4) return;
    this.zoom = zoom;
    this.layout();
  }

  private layout(): void {
    this.layoutRuler();
    this.layoutOpenBadge();
    this.layoutRampBadge();
  }

  private layoutRuler(): void {
    const z = this.zoom, s = labelScale(z, A.fontPx, STUNT.minTextPx, A.maxLabelScale);
    const screenH = A.fontPx * A.labelBox * s * z;
    const u = this.geom.unitPx, max = this.maxHeight, start = Math.round(this.panel.problem.eq.start);
    const sides: [Text[], WallArt, number[]][] = [
      [this.entryLabels, this.entry, [0, 10, start]], [this.exitLabels, this.exit, [0, 10, this.target]],
    ];
    sides.forEach(([labels, wall, must]) => {
      const slots = new Map(layoutLabels(max, z, u, screenH, must, A.labelSpacing).map((l) => [l.height, l.dy]));
      labels.forEach((t, k) => {
        const dy = slots.get(k);
        if (dy === undefined) { t.setVisible(false); return; }
        const hi = k === must[2];
        t.setText(String(k)).setVisible(true).setScale(s * (hi ? 1.15 : 1));
        t.setPosition(wall.layout.labelX, this.yOf(k) + dy);
        t.setColor(hi ? C.labelOpening : k > 0 && k % 10 === 0 ? C.labelTen : C.label);
      });
    });
  }

  private layoutOpenBadge(): void {
    const s = labelScale(this.zoom, A.openingFontPx, STUNT.minTextPx, A.maxLabelScale);
    this.openText.setText(String(this.target));
    const pw = Math.max(this.openText.width + 56, 120), ph = this.openText.height + 26, tailH = 30;
    const L = this.exit.layout, floorY = this.yOf(this.cur), ceilY = floorY - this.geom.openingPx;
    const above = ceilY - (ph + tailH) * s - 12 >= L.y + 40;
    this.openPlate.setSize(pw, ph);
    if (above) {
      this.openPlate.setOrigin(1, 1).setPosition(0, -tailH);
      this.openText.setPosition(-pw / 2, -tailH - ph / 2);
      this.openTail.setOrigin(0.5, 0).setFlipY(false).setDisplaySize(40, tailH).setPosition(-pw / 2, -tailH - 3);
      this.openBadge.setPosition(L.faceX - 14, ceilY - 4);
    } else {
      this.openPlate.setOrigin(1, 0).setPosition(0, tailH);
      this.openText.setPosition(-pw / 2, tailH + ph / 2);
      this.openTail.setOrigin(0.5, 1).setFlipY(true).setDisplaySize(40, tailH).setPosition(-pw / 2, tailH + 3);
      this.openBadge.setPosition(L.faceX - 14, floorY + 4);
    }
    this.openBadge.setScale(s);
  }

  private mathSpan(): { x0: number; x1: number; topY: number } {
    const g = this.geom, ms = g.segments.filter((m) => m.kind === 'math');
    const x0 = ms.length ? Math.min(...ms.map((m) => m.x0)) : g.entryWallX, x1 = ms.length ? Math.max(...ms.map((m) => m.x1)) : g.exitWallX;
    const pts = clipPolyline(drawnTop(g, x0 - 10, x1 + 10), x0, x1);
    return { x0, x1, topY: Math.min(...pts.map((p) => p.y)) };
  }

  private layoutRampBadge(): void {
    const s = labelScale(this.zoom, A.rampFontPx, STUNT.minTextPx, A.maxLabelScale);
    const pw = Math.max(this.rampText.width + 64, 130), ph = this.rampText.height + 30;
    this.rampPlate.setSize(pw, ph).setPosition(0, 0);
    this.rampText.setPosition(0, -ph / 2);
    const m = this.mathSpan();
    this.rampBadge.setPosition((m.x0 + m.x1) / 2, m.topY - 30 * s).setScale(s);
    this.rampBase = s;
  }
  private rampBase = 1;

  setRampLabel(text: string): void {
    this.rampText.setText(minus(text));
    this.layoutRampBadge();
  }

  // ---------------------------------------------------------------- geometry / focus

  private buildDecor(): void {
    this.decor.forEach((d) => d.destroy());
    const g = this.geom, inFeature = (a: number): boolean => g.segments.some((m) => m.kind === 'feature' && m.feature === 'gap' && a >= m.x0 && a <= m.x1);
    const imgs = gapsIn(g).filter(([a]) => !inFeature(a)).flatMap(([a, b]) => placeSpots(this.scene, gapSpots(g, a, b)));
    this.flags = imgs;
    this.decor = [buildHillDecor(this.scene, g, this.panel.theme, this.panel.seed), { destroy: () => imgs.forEach((i) => i.destroy()) }];
  }

  /** Party garland hung between the two wall tops (baked pennant sections along a sagging curve, behind everything). */
  private buildBunting(): void {
    this.bunting.forEach((b) => b.destroy());
    const A = STUNT_ART.party, key = stuntTexture(this.scene, K.deco.bunting);
    const a = this.entry.layout, b = this.exit.layout;
    const x0 = a.bodyX1 - 6, x1 = b.bodyX0 + 6, y0 = a.y + 22;
    const n = Math.max(2, Math.round((x1 - x0) / A.buntingSectionPx)), sec = (x1 - x0) / n;
    const yAt = (u: number): number => y0 + A.buntingSagPx * 4 * u * (1 - u);
    this.bunting = Array.from({ length: n }, (_, i) => {
      const u0 = i / n, u1 = (i + 1) / n, xa = x0 + sec * i, ya = yAt(u0), yb = yAt(u1);
      return this.scene.add.image(xa, ya - 6, key).setOrigin(0, 0).setDepth(DEPTH.scenery + 1)
        .setDisplaySize(Math.hypot(sec, yb - ya), 56).setRotation(Math.atan2(yb - ya, sec));
    });
  }

  /** Optional hook: the play scene may feed every run sample here (any segment) for landing confetti, dust and speed lines. */
  carAt(s: PathSample): void {
    if (s.t < this.lastCarT - 1e-6) this.streakCool = 0;
    this.lastCarT = s.t;
    const A = STUNT_ART.party;
    if (s.land && s.land > 0.04) {
      // Features already puff dust on their own segments; the panel covers the plain track and adds confetti for big air.
      if (this.geom.segments[s.segment]?.kind !== 'feature') { this.fx.burst('dust', s.x, s.y - 6, Math.round(4 + s.land * 10)); if (s.land > 0.4) this.fx.burst('sparkle', s.x, s.y - 20, 3); }
      if (s.land > A.bigLand) { this.fx.burst('confetti', s.x, s.y - 30, 14); this.fx.burst('sparkle', s.x, s.y - 40, 5); }
    }
    if (s.airborne && this.streakCool <= 0) {
      this.streakCool = A.streakEvery;
      this.fx.burst('streak', s.x - 70 - Math.random() * 50, s.y - 18 - Math.random() * 60, 1);
    }
  }

  setGeometry(geom: PanelGeometry): void {
    this.geom = geom;
    this.ground.build(geom);
    this.buildDecor();
    this.buildRampGlow();
    this.layoutRampBadge();
  }

  private buildRampGlow(): void {
    this.rampGlow?.destroy(); this.rampGlow = undefined;
    if (this.rampGlowKey && this.scene.textures.exists(this.rampGlowKey)) this.scene.textures.remove(this.rampGlowKey);
    const m = this.mathSpan(), g0 = this.geom;
    const pts = clipPolyline(drawnTop(g0, m.x0 - 10, m.x1 + 10), m.x0, m.x1);
    const pad = 50, ys = pts.map((p) => p.y);
    const x = m.x0 - pad, y = Math.min(...ys) - pad, w = m.x1 - m.x0 + 2 * pad, h = Math.max(...ys) - Math.min(...ys) + 2 * pad + A.stripThick;
    this.rampGlowKey = `stunt:rglow:${this.id}:${Math.round(h)}:${Math.round(w)}`;
    const tex = this.scene.textures.createCanvas(this.rampGlowKey, Math.ceil(w), Math.ceil(h));
    if (!tex) return;
    const c = tex.getContext();
    c.translate(-x, -y);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y + A.stripThick / 2) : c.moveTo(p.x, p.y + A.stripThick / 2)));
    c.shadowColor = C.glow; c.shadowBlur = 24; c.lineWidth = 44; c.strokeStyle = 'rgba(255,241,118,0.55)'; c.stroke();
    c.shadowBlur = 0; c.lineWidth = 12; c.strokeStyle = '#ffffff'; c.stroke();
    tex.refresh();
    this.rampGlow = this.scene.add.image(x, y, this.rampGlowKey).setOrigin(0, 0).setDepth(DEPTH.ground + 2).setAlpha(0);
  }

  setFocus(target: 'opening' | 'ramp' | 'none'): void { this.focus = target; }

  // ---------------------------------------------------------------- reactions

  hitWall(x: number, y: number): void {
    this.shakeT = A.wobbleSec;
    this.fx.burst('dust', x, y, 12);
    this.fx.burst('crumbs', x - 10, y, 9);
  }

  passWall(): void {
    const L = this.exit.layout, y = this.yOf(this.cur) - this.geom.openingPx / 2;
    this.fx.burst('sparkle', L.faceX, y, 22);
    this.fx.burst('confetti', L.faceX, y, 12);
  }

  update(dt: number): void {
    if (this.dirty) {
      this.dirty = false;
      this.ground.build(this.geom);
      this.entry.draw(); this.exit.draw();
      this.applyOpening();
    }
    this.streakCool -= dt;
    flutterFlags(this.flags, performance.now() / 1000);
    this.phase += dt * A.pulseRate;
    const pulse = 0.5 + 0.5 * Math.sin(this.phase);
    if (this.slideT < 1) {
      this.slideT = Math.min(1, this.slideT + dt / A.openingSlideSec);
      const e = this.slideT * this.slideT * (3 - 2 * this.slideT);
      this.cur = this.slideFrom + (this.target - this.slideFrom) * e;
      this.applyOpening();
    } else if (this.shakeT > 0) this.applyOpening();
    if (this.shakeT > 0) { this.shakeT = Math.max(0, this.shakeT - dt); if (this.shakeT === 0) this.applyOpening(); }
    this.glow.setAlpha(this.focus === 'opening' ? 0.35 + 0.65 * pulse : 0);
    this.rampGlow?.setAlpha(this.focus === 'ramp' ? 0.3 + 0.7 * pulse : 0);
    this.rampBadge.setScale(this.rampBase * (this.focus === 'ramp' ? 1 + 0.07 * pulse : 1));
    this.openBadge.setScale(labelScale(this.zoom, A.openingFontPx, STUNT.minTextPx, A.maxLabelScale) * (this.focus === 'opening' ? 1 + 0.06 * pulse : 1));
  }

  destroy(): void {
    this.unsub();
    this.ground.destroy(); this.entry.destroy(); this.exit.destroy(); this.fx.destroy();
    this.lintel.destroy(); this.sill.destroy(); this.decor.forEach((d) => d.destroy()); this.glow.destroy(); this.rampGlow?.destroy(); this.bunting.forEach((b) => b.destroy());
    if (this.rampGlowKey && this.scene.textures.exists(this.rampGlowKey)) this.scene.textures.remove(this.rampGlowKey);
    for (const t of [...this.entryLabels, ...this.exitLabels]) t.destroy();
    this.openBadge.destroy(); this.rampBadge.destroy();
  }
}

export const buildPanel: BuildPanel = (scene, panel, geom, maxHeight) => new PanelViewImpl(scene, panel, geom, maxHeight);
