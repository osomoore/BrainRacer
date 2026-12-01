/**
 * PanelView implementation: ground + one wall per gate + target ring + three math labels (start value, operator and
 * operand, selected end value) + faint height lines + the transition set dressing. Everything is baked or a static
 * image; the counter-scaled labels are the only per-zoom work.
 *
 * Shared gates: panel i's exit wall IS panel i+1's entry wall, so only panel 0 draws an entry wall. The gate's value is
 * labelled once per moment: panel i's END label (green, left of its exit gate) and panel i+1's START label (blue, right of
 * the same gate) are the same number, so a start label stays hidden until its panel is first the one being played
 * (`setFocus` with a target) and showing it hides the previous panel's end label. The end label becomes the start label.
 */
import Phaser from 'phaser';
import { STUNT, STUNT_ART, STUNT_HUD } from '../../config';
import { DEPTH, type PanelView } from '../../core/runtime';
import type { Panel, PanelGeometry, PathSample } from '../../core/types';
import { K } from '../textures';
import { RING_TEX } from '../paint/drawPanel';
import { onStuntPainted, startStuntPaint, stuntTexture } from '../paint/painted';
import { buildHillDecor, flutterFlags, gapSpots, gapsIn, placeSpots } from '../features/decor';
import { Fx } from './fx';
import { clipPolyline } from './geom';
import { GroundArt, drawnTop } from './ground';
import { courseTopY, labelScale, rampLabelSide, rampPlateCenter, rampPlateEdgeY } from './labels';
import { HeightLinesArt } from './lines';
import { Plate } from './plate';
import { TransitionArt } from './transition';
import { WallArt, ensureWallTextures, wallLayout } from './walls';

const A = STUNT_ART;
let nextId = 1;
/** Every live panel view (to find the neighbour that shares a gate). */
const live = new Set<PanelViewImpl>();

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
  private entry?: WallArt;
  private exit: WallArt;
  private fx: Fx;
  private lines: HeightLinesArt;
  private trans: TransitionArt;
  private lintel?: Phaser.GameObjects.Image;
  private sill?: Phaser.GameObjects.Image;
  private ringBack: Phaser.GameObjects.Image;
  private ringFront: Phaser.GameObjects.Image;
  private decor: { destroy(): void }[] = [];
  private flags: Phaser.GameObjects.Image[] = [];
  private bunting: Phaser.GameObjects.Image[] = [];
  private streakCool = 0;
  private lastCarT = -1;
  private glow: Phaser.GameObjects.Image;
  private rampGlow?: Phaser.GameObjects.Image;
  private rampGlowKey = '';
  private blinkT = 0;
  private viewTop = -Infinity;
  private startPlate: Plate;
  private rampPlate: Plate;
  private endPlate: Plate;
  private startShown: boolean;
  private endShown = true;
  private zoom = 1;
  private endX = 0;
  private endClearY = Infinity;
  private focus: 'opening' | 'ramp' | 'none' = 'none';
  private target: number;
  private cur: number;
  private slideFrom: number;
  private slideT = 1;
  private shakeT = 0;
  private phase = 0;
  private dirty = false;
  private unsub: () => void;

  constructor(private scene: Phaser.Scene, readonly panel: Panel, private geom: PanelGeometry, private maxHeight: number, minHeight: number) {
    ensureWallTextures(scene);
    const p = panel.problem;
    const init = p.ask === 'result' && p.initial.kind === 'number' ? p.initial.value : p.eq.result;
    this.target = this.cur = this.slideFrom = Phaser.Math.Clamp(init, 0, maxHeight);
    this.startShown = panel.index === 0;

    this.lines = new HeightLinesArt(scene, this.id, geom, minHeight);
    this.ground = new GroundArt(scene, this.id);
    this.ground.build(geom);
    this.trans = new TransitionArt(scene, this.id, geom);
    // Panel 0 has the only entry wall (every later panel starts at the previous panel's exit gate).
    if (panel.index === 0) {
      const startH = Phaser.Math.Clamp(p.eq.start, 0, maxHeight), floorY = this.yOf(startH);
      this.entry = new WallArt(scene, this.id, geom, maxHeight, 'entry');
      this.entry.setOpeningY(floorY);
      const bar = stuntTexture(scene, K.opening.frame), L = this.entry.layout;
      this.sill = scene.add.image(L.x + L.w / 2, floorY + A.gateBarPx / 2, bar).setDisplaySize(L.w + 24, A.gateBarPx).setDepth(DEPTH.wall + 1);
      this.lintel = scene.add.image(L.x + L.w / 2, floorY - geom.openingPx - A.gateBarPx / 2, bar).setDisplaySize(L.w + 24, A.gateBarPx).setDepth(DEPTH.wall + 1);
    }
    this.exit = new WallArt(scene, this.id, geom, maxHeight, 'exit');
    this.fx = new Fx(scene);

    // The end gate is a TARGET: a red/white ring around the opening (its near half in front of the car), glowing disc inside.
    this.ringBack = scene.add.image(0, 0, stuntTexture(scene, K.opening.ringBack)).setDepth(DEPTH.wall + 1);
    this.ringFront = scene.add.image(0, 0, stuntTexture(scene, K.opening.ringFront)).setDepth(DEPTH.featureFront);
    const rs = geom.openingPx / RING_TEX.inner;
    this.ringBack.setScale(rs); this.ringFront.setScale(rs);
    this.buildDecor();
    this.buildBunting();
    this.glow = scene.add.image(0, 0, stuntTexture(scene, K.opening.glow)).setDepth(DEPTH.wall + 3).setAlpha(0);

    this.startPlate = new Plate(scene, 'start', DEPTH.wall + 4);
    this.rampPlate = new Plate(scene, 'ramp', DEPTH.wall + 4);
    this.endPlate = new Plate(scene, 'end', DEPTH.wall + 4);
    this.startPlate.setText(String(Math.round(p.eq.start)));
    this.rampPlate.setText(defaultRampLabel(panel));
    this.endPlate.setText(String(this.target));

    this.buildRampGlow();
    this.layout();
    this.applyOpening();
    this.applyVisibility();
    live.add(this);
    this.unsub = onStuntPainted(() => { this.dirty = true; });
    void startStuntPaint();
  }

  // ---------------------------------------------------------------- helpers

  private yOf(h: number): number { return this.geom.groundY - h * this.geom.unitPx; }

  private scale(): number { return labelScale(this.zoom, A.labelFontPx, STUNT.minTextPx, A.maxLabelScale); }

  /** The panel whose exit gate is this panel's entry gate (same scene and pane), if built. */
  private previous(): PanelViewImpl | undefined {
    for (const v of live) if (v !== this && v.scene === this.scene && v.geom.groundY === this.geom.groundY && Math.abs(v.geom.exitWallX - this.geom.entryWallX) < 1) return v;
    return undefined;
  }

  private applyVisibility(): void {
    this.startPlate.setVisible(this.startShown);
    this.endPlate.setVisible(this.endShown);
  }

  // ---------------------------------------------------------------- opening

  setOpening(height: number): void {
    const h = Phaser.Math.Clamp(Math.round(height), 0, this.maxHeight);
    if (h === this.target) return;
    this.slideFrom = this.cur; this.target = h; this.slideT = 0;
    this.endPlate.setText(String(h));
    this.layout();
  }

  private applyOpening(): void {
    const L = this.exit.layout, floorY = this.yOf(this.cur), shake = this.shakeOffset();
    this.exit.setOpeningY(floorY);
    for (const im of this.exit.images) im.x = L.x + shake;
    const cx = L.x + L.w / 2 + shake, cy = floorY - this.geom.openingPx / 2;
    this.ringBack.setPosition(cx, cy); this.ringFront.setPosition(cx, cy);
    this.glow.setPosition(cx, cy).setDisplaySize(L.w + 70, this.geom.openingPx + 2 * A.gateBarPx + 44);
    this.layoutEnd();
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
    const s = this.scale(), g = this.geom, side = rampLabelSide(this.panel.problem.eq.op);
    const pulseScale = s * (1 + A.plate.pulseScale);
    const ground = drawnTop(g, g.entryWallX, g.exitWallX);
    const clearance = A.plate.carClearUnits * g.unitPx;
    const clearY = (x0: number, x1: number): number => courseTopY(ground, g.stunts, x0 - clearance, x1 + clearance) - clearance;

    const startX = g.entryWallX + g.wallThick + 70 * s;
    const [startLeft, startRight] = this.startPlate.pointerSpan(startX, 'left', s);
    const startY = this.yOf(this.panel.problem.eq.start) - clearance;
    this.startPlate.placePointer(startX, Math.min(startY, clearY(startLeft, startRight)), 'left', s);

    // Keep the plate inside the exit wall so the focus pulse stays in view at the split-screen edge.
    const [, endOverhang] = this.endPlate.pointerSpan(0, 'right', pulseScale);
    this.endX = this.exit.layout.bodyX0 - endOverhang;
    const [endLeft, endRight] = this.endPlate.pointerSpan(this.endX, 'right', pulseScale);
    this.endClearY = clearY(endLeft - A.wobbleAmpPx, endRight + A.wobbleAmpPx);
    this.layoutEnd();

    const halfW = this.rampPlate.width * pulseScale / 2, gap = A.plate.gapPx * s;
    const center = g.originX + g.width / 2;
    const anchor = g.mathLabel?.x ?? center;
    let rampLeft = startRight + gap;
    if (side === 'below') {
      // The aim frame centers the course. Reserve the launch row at the narrowest pane width.
      const row = STUNT_HUD.launchRow;
      const rowRight = row.left + 2 * STUNT_HUD.compact.goW + row.gap + row.inset;
      rampLeft = Math.max(rampLeft, center + (rowRight - STUNT.width / 4) / this.zoom);
    }
    const cx = rampPlateCenter(anchor, halfW, rampLeft, endLeft - A.wobbleAmpPx - gap);
    const y = side === 'below' ? rampPlateEdgeY(side, ground, cx, halfW, gap, A.stripThick)
      : Math.min(clearY(cx - halfW, cx + halfW), g.mathLabel?.y ?? Infinity);
    this.rampPlate.placeEdge(cx, y, side, s);
  }

  /** The end pointer follows the opening until it reaches the clearance above the run. */
  private layoutEnd(): void {
    const x = this.endX + this.shakeOffset();
    const ceilY = this.yOf(this.cur) - this.geom.openingPx;
    const lift = A.plate.endLiftUnits * this.geom.unitPx;
const s = this.scale();
    // Never above the view: the plate (pointer + body + pulse growth) stays below the pane's top edge.
    const minY = this.viewTop + (A.plate.tailPx + this.endPlate.height * (1 + A.plate.pulseScale)) * s + A.plate.gapPx;
    this.endPlate.placePointer(x, Math.max(minY, Math.min(ceilY - 16, this.endClearY) - lift), 'right', s);
  }

  private mathSpan(): { x0: number; x1: number; topY: number } {
    const g = this.geom, ms = g.segments.filter((m) => m.kind === 'math');
    const x0 = ms.length ? Math.min(...ms.map((m) => m.x0)) : g.entryWallX, x1 = ms.length ? Math.max(...ms.map((m) => m.x1)) : g.exitWallX;
    const pts = clipPolyline(drawnTop(g, x0 - 10, x1 + 10), x0, x1);
    return { x0, x1, topY: Math.min(...pts.map((p) => p.y)) };
  }

  setRampLabel(text: string): void {
    this.rampPlate.setText(text);
    this.layout();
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
    const P = STUNT_ART.party, key = stuntTexture(this.scene, K.deco.bunting);
    const a = wallLayout(this.geom, this.maxHeight, 'entry'), b = this.exit.layout;
    const x0 = a.bodyX1 - 6, x1 = b.bodyX0 + 6, y0 = a.y + 22;
    const n = Math.max(2, Math.round((x1 - x0) / P.buntingSectionPx)), sec = (x1 - x0) / n;
    const yAt = (u: number): number => y0 + P.buntingSagPx * 4 * u * (1 - u);
    this.bunting = Array.from({ length: n }, (_, i) => {
      const u0 = i / n, u1 = (i + 1) / n, xa = x0 + sec * i, ya = yAt(u0), yb = yAt(u1);
      return this.scene.add.image(xa, ya - 6, key).setOrigin(0, 0).setDepth(DEPTH.scenery + 1)
        .setDisplaySize(Math.hypot(sec, yb - ya), 56).setRotation(Math.atan2(yb - ya, sec));
    });
  }

  /** Optional hook: the play scene feeds every run sample here (any segment) for landing confetti, dust, speed lines and the bounce pad. */
  carAt(s: PathSample): void {
    if (s.t < this.lastCarT - 1e-6) this.streakCool = 0;
    this.lastCarT = s.t;
    const P = STUNT_ART.party;
    this.trans.carAt(s);
    if (s.land && s.land > 0.04) {
      // Features already puff dust on their own segments; the panel covers the plain track and adds confetti for big air.
      if (this.geom.segments[s.segment]?.kind !== 'feature') { this.fx.burst('dust', s.x, s.y - 6, Math.round(4 + s.land * 10)); if (s.land > 0.4) this.fx.burst('sparkle', s.x, s.y - 20, 3); }
      if (s.land > P.bigLand) { this.fx.burst('confetti', s.x, s.y - 30, 14); this.fx.burst('sparkle', s.x, s.y - 40, 5); }
    }
    if (s.airborne && this.streakCool <= 0) {
      this.streakCool = P.streakEvery;
      this.fx.burst('streak', s.x - 70 - Math.random() * 50, s.y - 18 - Math.random() * 60, 1);
    }
  }

  setGeometry(geom: PanelGeometry): void {
    this.geom = geom;
    this.ground.build(geom);
    this.trans.build(geom);
    this.buildDecor();
    this.buildRampGlow();
    this.layout();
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
    c.shadowColor = A.col.glow; c.shadowBlur = 24; c.lineWidth = 44; c.strokeStyle = 'rgba(255,241,118,0.55)'; c.stroke();
    c.shadowBlur = 0; c.lineWidth = 12; c.strokeStyle = '#ffffff'; c.stroke();
    tex.refresh();
    this.rampGlow = this.scene.add.image(x, y, this.rampGlowKey).setOrigin(0, 0).setDepth(DEPTH.ground + 2).setAlpha(0);
  }

  setFocus(target: 'opening' | 'ramp' | 'none'): void {
    this.focus = target;
    if (target !== 'none' && !this.startShown) {
      // This panel is now the one being played: its start label shows and replaces the previous panel's end label.
      this.startShown = true;
      this.previous()?.hideEndLabel();
      this.applyVisibility();
    }
  }

  private hideEndLabel(): void { this.endShown = false; this.applyVisibility(); }

  // ---------------------------------------------------------------- reactions

  setViewTop(worldY: number): void {
    if (Math.abs(worldY - this.viewTop) < 0.5) return;
    this.viewTop = worldY;
    this.layoutEnd();
  }

  /** Board positions of the start and end numbers (world coords) for the result copies; also starts the blink. */
  labelAnchors(): { start: { x: number; y: number; px: number }; end: { x: number; y: number; px: number } } {
    this.blinkT = A.plate.blinkSec;
    return { start: this.startPlate.anchor(), end: this.endPlate.anchor() };
  }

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
      this.trans.build(this.geom);
      this.entry?.draw(); this.exit.draw();
      this.applyOpening();
    }
    this.streakCool -= dt;
    if (this.blinkT > 0) {
      this.blinkT = Math.max(0, this.blinkT - dt);
      const a = this.blinkT > 0 && Math.floor(this.blinkT * A.plate.blinkHz * 2) % 2 === 0 ? 0.2 : 1;
      this.startPlate.setAlpha(a); this.endPlate.setAlpha(a);
    }
    this.trans.update(dt);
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
    const op = this.focus === 'opening', rp = this.focus === 'ramp';
    this.glow.setAlpha(op ? 0.35 + 0.65 * pulse : 0);
    this.rampGlow?.setAlpha(rp ? 0.3 + 0.7 * pulse : 0);
    this.endPlate.pulse(op ? 1 + A.plate.pulseScale * pulse : 1, op ? 0.4 + 0.6 * pulse : 0);
    this.rampPlate.pulse(rp ? 1 + A.plate.pulseScale * pulse : 1, rp ? 0.4 + 0.6 * pulse : 0);
  }

  destroy(): void {
    live.delete(this);
    this.unsub();
    this.lines.destroy(); this.ground.destroy(); this.trans.destroy(); this.entry?.destroy(); this.exit.destroy(); this.fx.destroy();
    this.lintel?.destroy(); this.sill?.destroy(); this.ringBack.destroy(); this.ringFront.destroy();
    this.decor.forEach((d) => d.destroy()); this.glow.destroy(); this.rampGlow?.destroy(); this.bunting.forEach((b) => b.destroy());
    if (this.rampGlowKey && this.scene.textures.exists(this.rampGlowKey)) this.scene.textures.remove(this.rampGlowKey);
    this.startPlate.destroy(); this.rampPlate.destroy(); this.endPlate.destroy();
  }
}

/** Build a panel's art. `minHeight` (default 1) is the lowest height line; the play scene may pass `track.minHeight`. */
export function buildPanel(scene: Phaser.Scene, panel: Panel, geom: PanelGeometry, maxHeight: number, minHeight = 1): PanelView {
  return new PanelViewImpl(scene, panel, geom, maxHeight, minHeight);
}
