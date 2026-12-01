/**
 * PanelView implementation: ground + one wall per gate + target ring + the course numbers (start value in the entry gate's
 * bar, end value in the exit gate's bar, the operation as a growing arrow at the math transition) + faint height lines +
 * the transition set dressing. Everything is baked or a static image; the counter-scaled labels are the only per-zoom work.
 *
 * Shared gates: panel i's exit wall IS panel i+1's entry wall, so only panel 0 draws an entry wall. Only the ACTIVE panel
 * (`setActive`) shows its numbers and arrow; every other panel's numbers fade out entirely, so a gate's value is never
 * drawn twice (panel i's end value and panel i+1's start value are the same number at the same gate).
 */
import Phaser from 'phaser';
import { STUNT, STUNT_ART, STUNT_HUD } from '../../config';
import { DEPTH, type PanelView } from '../../core/runtime';
import type { Panel, PanelGeometry, PathSample } from '../../core/types';
import { K } from '../textures';
import { RING_TEX } from '../paint/drawPanel';
import { onStuntPainted, startStuntPaint, stuntTexture } from '../paint/painted';
import { buildHillDecor, flutterFlags, gapSpots, gapsIn, placeSpots } from '../features/decor';
import { ArrowArt } from './arrow';
import { Fx } from './fx';
import { clipPolyline } from './geom';
import { GroundArt, drawnTop } from './ground';
import { courseTopY, labelScale, rampLabelSide, rampPlateCenter, rampPlateEdgeY } from './labels';
import { HeightLinesArt } from './lines';
import { startGateOf } from '../../logic/geometry';
import { Plate } from './plate';
import { TransitionArt } from './transition';
import { WallArt, ensureWallTextures, wallLayout } from './walls';

const A = STUNT_ART;
let nextId = 1;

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
  /** Independent panels: the small start-number gate (wall + frame bars), open at the start height. */
  private startGate?: { wall: WallArt; sill: Phaser.GameObjects.Image; lintel: Phaser.GameObjects.Image };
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
  private arrow?: ArrowArt;
  private rampText = '';
  private active = true;
  private activeSet = false;
  private vis = 1;
  private blinkA = 1;
  private zoom = 1;
  private startX = 0;
  private endX = 0;
  private running = false;
  private arrowP = 0;
  private arrowKey = '';
  private mathIdx: [number, number] = [-1, -1];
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
    this.buildStartGate();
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
    this.rampText = defaultRampLabel(panel);
    this.rampPlate.setText(this.rampText);
    this.endPlate.setText(String(this.target));

    this.buildRampGlow();
    this.buildArrow();
    this.layout();
    this.applyOpening();
    this.applyAlpha();
    this.unsub = onStuntPainted(() => { this.dirty = true; });
    void startStuntPaint();
  }

  // ---------------------------------------------------------------- helpers

  /** (Re)build the start-number gate: a thin low wall around an open gap at the start height (no body, never a crash). */
  private buildStartGate(): void {
    if (this.startGate) {
      this.startGate.wall.destroy(); this.startGate.sill.destroy(); this.startGate.lintel.destroy(); this.startGate = undefined;
    }
    const sg = startGateOf(this.geom);
    if (!sg) return;
    const g = { ...this.geom, entryWallX: sg.x0, wallThick: sg.x1 - sg.x0 };
    const wall = new WallArt(this.scene, `${this.id}s`, g, sg.h, 'entry');
    const floorY = this.yOf(sg.h), L = wall.layout;
    wall.setOpeningY(floorY);
    const bar = stuntTexture(this.scene, K.opening.frame);
    const sill = this.scene.add.image(L.x + L.w / 2, floorY + A.gateBarPx / 2, bar).setDisplaySize(L.w + 12, A.gateBarPx).setDepth(DEPTH.wall + 1);
    const lintel = this.scene.add.image(L.x + L.w / 2, floorY - this.geom.openingPx - A.gateBarPx / 2, bar).setDisplaySize(L.w + 12, A.gateBarPx).setDepth(DEPTH.wall + 1);
    this.startGate = { wall, sill, lintel };
  }

  private yOf(h: number): number { return this.geom.groundY - h * this.geom.unitPx; }

  private scale(): number { return labelScale(this.zoom, A.labelFontPx, STUNT.minTextPx, A.maxLabelScale); }

  /** Fade every number of this panel (bars, arrow, ramp label) with `vis`, combined with the result blink. */
  private applyAlpha(): void {
    const v = this.vis, ramp = this.panel.problem.ask !== 'result' && !this.running;
    this.startPlate.setAlpha(v * this.blinkA);
    this.endPlate.setAlpha(v * this.blinkA);
    this.rampPlate.setAlpha(ramp ? v : 0);
    this.arrow?.setAlpha(v);
  }

  /** Only the active panel shows its numbers; the others fade out entirely (snaps the first time it is set). */
  setActive(active: boolean): void {
    this.active = active;
    if (!this.activeSet) { this.activeSet = true; this.vis = active ? 1 : 0; this.applyAlpha(); }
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
    this.arrow?.setZoom(zoom);
    this.layout();
  }

  private layout(): void {
    const s = this.scale(), g = this.geom, side = rampLabelSide(this.panel.problem.eq.op);
    const pulseScale = s * (1 + A.plate.pulseScale);
    const ground = drawnTop(g, g.entryWallX, g.exitWallX);
    const clearance = A.plate.carClearUnits * g.unitPx;
    const clearY = (x0: number, x1: number): number => courseTopY(ground, g.stunts, x0 - clearance, x1 + clearance) - clearance;

    // The start value sits in the entry gate's bar and the end value in the exit gate's bar, two units above the opening.
    const sg = startGateOf(g);
    this.startX = sg ? (sg.x0 + sg.x1) / 2 : wallLayout(g, this.maxHeight, 'entry').bodyX0 + g.wallThick / 2;
    this.endX = this.exit.layout.bodyX0 + g.wallThick / 2;
    const [, startRight] = this.startPlate.span(this.startX, s);
    const [endLeft] = this.endPlate.span(this.endX, pulseScale);
    this.layoutStart();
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

  /** A number plate centred in a gate bar, `barUnits` above the opening's top edge, never above the pane's top edge. */
  private placeBar(plate: Plate, x: number, floorH: number): void {
    const s = this.scale(), u = this.geom.unitPx;
    const y = this.yOf(floorH) - this.geom.openingPx - A.plate.barUnits * u;
    plate.placeCenter(x, Math.max(y, this.viewTop + plate.height * (1 + A.plate.pulseScale) * s / 2 + A.plate.gapPx), s);
  }

  private layoutStart(): void { this.placeBar(this.startPlate, this.startX, Phaser.Math.Clamp(this.panel.problem.eq.start, 0, this.maxHeight)); }

  /** The end value follows the opening as it slides. */
  private layoutEnd(): void { this.placeBar(this.endPlate, this.endX + this.shakeOffset(), this.cur); }

  private mathSpan(): { x0: number; x1: number; topY: number } {
    const g = this.geom, ms = g.segments.filter((m) => m.kind === 'math');
    const x0 = ms.length ? Math.min(...ms.map((m) => m.x0)) : g.entryWallX, x1 = ms.length ? Math.max(...ms.map((m) => m.x1)) : g.exitWallX;
    const pts = clipPolyline(drawnTop(g, x0 - 10, x1 + 10), x0, x1);
    return { x0, x1, topY: Math.min(...pts.map((p) => p.y)) };
  }

  setRampLabel(text: string): void {
    this.rampPlate.setText(text);
    if (text !== this.rampText) { this.rampText = text; this.buildArrow(); }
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
    if (!this.running) { this.running = true; this.applyAlpha(); }
    // The arrow grows behind the car through the math transition and stays once it is across.
    const [m0, m1] = this.mathIdx;
    if (m0 >= 0) {
      const seg = this.geom.segments[s.segment];
      const p = s.segment > m1 ? 1 : s.segment < m0 ? 0 : Phaser.Math.Clamp((s.x - this.geom.segments[m0].x0) / Math.max(1, this.geom.segments[m1].x1 - this.geom.segments[m0].x0), 0, 1);
      if (seg && p > this.arrowP) { this.arrowP = p; this.arrow?.setProgress(p); }
    }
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

  /** The operation arrow at the math transition: from the start height to the result height, hidden until the run. */
  private buildArrow(): void {
    this.arrow?.destroy(); this.arrow = undefined;
    const g = this.geom, idx = g.segments.flatMap((m, i) => (m.kind === 'math' ? [i] : []));
    this.mathIdx = idx.length ? [idx[0], idx[idx.length - 1]] : [-1, -1];
    if (!idx.length) return;
    const a = g.segments[idx[0]], b = g.segments[idx[idx.length - 1]];
    if (Math.abs(b.h1 - a.h0) < 1e-6) return;
    // Live-ramp panels (operand/operator asks): a changed answer makes the grown arrow stale, so it starts over.
    const key = `${this.yOf(a.h0).toFixed(1)}|${this.yOf(b.h1).toFixed(1)}|${this.rampText}`;
    if (this.panel.problem.ask !== 'result' && this.arrowKey && key !== this.arrowKey) this.arrowP = 0;
    this.arrowKey = key;
    this.arrow = new ArrowArt(this.scene, (a.x0 + b.x1) / 2, this.yOf(a.h0), this.yOf(b.h1), this.rampText);
    this.arrow.setZoom(this.zoom);
    this.arrow.setProgress(this.arrowP);
    this.arrow.setAlpha(this.vis);
  }

  setGeometry(geom: PanelGeometry): void {
    this.geom = geom;
    this.ground.build(geom);
    this.trans.build(geom);
    this.buildStartGate();
    this.buildDecor();
    this.buildRampGlow();
    this.buildArrow();
    this.layout();
  }

  private buildRampGlow(): void {
    this.rampGlow?.destroy(); this.rampGlow = undefined;
    if (this.rampGlowKey && this.scene.textures.exists(this.rampGlowKey)) this.scene.textures.remove(this.rampGlowKey);
    const m = this.mathSpan(), g0 = this.geom;
    const pts = clipPolyline(drawnTop(g0, m.x0 - 10, m.x1 + 10), m.x0, m.x1);
    const pad = 50, ys = pts.map((p) => p.y);
    const x = m.x0 - pad, y = Math.min(...ys) - pad, w = m.x1 - m.x0 + 2 * pad, h = Math.max(...ys) - Math.min(...ys) + 2 * pad + A.stripThick;
    // Live ramps (operator / operand asks) only; a huge Freestyle climb needs none and would not fit a texture.
    if (w > STUNT_ART.canvasMaxPx || h > STUNT_ART.canvasMaxPx) { this.rampGlowKey = ''; return; }
    this.rampGlowKey = `stunt:rglow:${this.id}:${Math.round(h)}:${Math.round(w)}`;
    const tex = this.scene.textures.createCanvas(this.rampGlowKey, Math.ceil(w / 2), Math.ceil(h / 2));
    if (!tex) return;
    const c = tex.getContext();
    c.scale(0.5, 0.5); // baked at half resolution, shown 2x (blur is in device px, so it is halved too)
    c.translate(-x, -y);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y + A.stripThick / 2) : c.moveTo(p.x, p.y + A.stripThick / 2)));
    c.shadowColor = A.col.glow; c.shadowBlur = 12; c.lineWidth = 44; c.strokeStyle = 'rgba(255,241,118,0.55)'; c.stroke();
    c.shadowBlur = 0; c.lineWidth = 12; c.strokeStyle = '#ffffff'; c.stroke();
    tex.refresh();
    this.rampGlow = this.scene.add.image(x, y, this.rampGlowKey).setOrigin(0, 0).setScale(2).setDepth(DEPTH.ground + 2).setAlpha(0);
  }

  setFocus(target: 'opening' | 'ramp' | 'none'): void {
    this.focus = target;
    if (target !== 'none') {
      // Aiming again: an arrow that already grew stays (it only fades when another panel becomes active).
      this.running = false;
      this.applyAlpha();
    }
  }

  // ---------------------------------------------------------------- reactions

  setViewTop(worldY: number): void {
    if (Math.abs(worldY - this.viewTop) < 0.5) return;
    this.viewTop = worldY;
    this.layoutStart();
    this.layoutEnd();
  }

  /** Board positions of the start and end numbers (world coords) for the result copies; also starts the blink. */
  labelAnchors(): { start: { x: number; y: number; px: number }; end: { x: number; y: number; px: number }; op?: { x: number; y: number; px: number } } {
    return { start: this.startPlate.anchor(), end: this.endPlate.anchor(), op: this.arrow?.anchor() ?? undefined };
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
      this.entry?.draw(); this.exit.draw(); this.startGate?.wall.draw();
      this.applyOpening();
    }
    this.streakCool -= dt;
    if (this.blinkT > 0) {
      this.blinkT = Math.max(0, this.blinkT - dt);
      this.blinkA = this.blinkT > 0 && Math.floor(this.blinkT * A.plate.blinkHz * 2) % 2 === 0 ? 0.2 : 1;
      this.applyAlpha();
    }
    const want = this.active ? 1 : 0;
    if (this.vis !== want) {
      this.vis = this.vis < want ? Math.min(want, this.vis + dt / A.numberFadeSec) : Math.max(want, this.vis - dt / A.numberFadeSec);
      this.applyAlpha();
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
    this.unsub();
    this.lines.destroy(); this.ground.destroy(); this.trans.destroy(); this.entry?.destroy(); this.exit.destroy();
    this.startGate?.wall.destroy(); this.startGate?.sill.destroy(); this.startGate?.lintel.destroy(); this.fx.destroy();
    this.lintel?.destroy(); this.sill?.destroy(); this.ringBack.destroy(); this.ringFront.destroy();
    this.decor.forEach((d) => d.destroy()); this.glow.destroy(); this.rampGlow?.destroy(); this.bunting.forEach((b) => b.destroy());
    if (this.rampGlowKey && this.scene.textures.exists(this.rampGlowKey)) this.scene.textures.remove(this.rampGlowKey);
    this.startPlate.destroy(); this.rampPlate.destroy(); this.endPlate.destroy(); this.arrow?.destroy();
  }
}

/** Build a panel's art. `minHeight` (default 1) is the lowest height line; the play scene may pass `track.minHeight`. */
export function buildPanel(scene: Phaser.Scene, panel: Panel, geom: PanelGeometry, maxHeight: number, minHeight = 1): PanelView {
  return new PanelViewImpl(scene, panel, geom, maxHeight, minHeight);
}
