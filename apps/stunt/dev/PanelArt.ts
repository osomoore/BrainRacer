/**
 * Dev scene for the panel/feature/backdrop art. `stunt.html?dev=PanelArt`
 * Keys: 1/2/3 style (stairs/ramp/jump), T theme, F feature, W/S opening, Z/X zoom, H hit/pass, P split view, R ramp focus,
 * O opening focus. URL: style, theme, feature (none|loop|snow|water|hoops|mud|all), zoom, split=1, max, start, delta,
 * open, car=0|1, focus=opening|ramp, hit=1|pass=1, art=shapes.
 */
import Phaser from 'phaser';
import { STUNT, STUNT_GEOM } from '../config';
import { buildBackdrop, buildPanel, FEATURE_ART } from '../art';
import { startStuntPaint } from '../art/paint/painted';
import { type PanelView, type FeatureView, DEPTH } from '../core/runtime';
import type { FeatureId, Panel, PanelGeometry, PathSample, Pt, Segment, StyleId, ThemeId } from '../core/types';

const STYLES: StyleId[] = ['stairs', 'ramp', 'jump'];
const THEMES: ThemeId[] = ['toyroom', 'desert', 'snowpeak', 'beach', 'night'];
const FEATS: (FeatureId | 'none' | 'all')[] = ['none', 'loop', 'snow', 'water', 'hoops', 'mud', 'all'];

/** Hand-built geometry that follows docs/STUNT.md (segments, heights in units, worldY = groundY - h * unitPx). */
function makeGeometry(style: StyleId, feats: FeatureId[], maxHeight: number, h0: number, h1: number): PanelGeometry {
  const unitPx = STUNT.unitPx, G = STUNT_GEOM, groundY = 1400, originX = 300;
  const entryWallX = originX + G.wallThick;
  const yOf = (h: number) => groundY - h * unitPx;
  const segs: Segment[] = [];
  const top: Pt[] = [{ x: originX, y: yOf(h0) }];
  const gaps: [number, number][] = [];
  let x = entryWallX;
  segs.push({ kind: 'entry', x0: x, x1: x + G.runIn, h0, h1: h0 });
  top.push({ x: x + G.runIn, y: yOf(h0) }); x += G.runIn;
  for (const f of feats) {
    const len = G.featureLen[f];
    segs.push({ kind: 'feature', feature: f, x0: x, x1: x + len, h0, h1: h0 });
    x += len; top.push({ x, y: yOf(h0) });
  }
  const n = Math.abs(h1 - h0);
  const mathLen = Math.max(G.mathMin[style], G.mathPerUnit[style] * n);
  const mx0 = x, mx1 = x + mathLen;
  segs.push({ kind: 'math', x0: mx0, x1: mx1, h0, h1 });
  if (style === 'stairs' && n > 0) {
    for (let i = 1; i <= n; i++) {
      const xa = mx0 + (mathLen * (i - 1)) / n, xb = mx0 + (mathLen * i) / n, y = yOf(h0 + (h1 > h0 ? i : -i));
      top.push({ x: xa, y: top[top.length - 1].y }, { x: xa, y }, { x: xb, y });
    }
  } else if (style === 'ramp') top.push({ x: mx1, y: yOf(h1) });
  else {
    top.push({ x: mx0 + G.jumpKicker, y: yOf(h0 + 0.9) }, { x: mx0 + G.jumpKicker, y: yOf(h0 + 0.9) }, { x: mx1, y: yOf(h1) });
    gaps.push([mx0 + G.jumpKicker, mx1]);
  }
  x = mx1;
  segs.push({ kind: 'exit', x0: x, x1: x + G.runOut, h0: h1, h1 });
  top.push({ x: x + G.runOut, y: yOf(h1) });
  const exitWallX = x + G.runOut;
  return {
    unitPx, originX, groundY, width: exitWallX + G.wallThick - originX, maxHeight, entryWallX, exitWallX, wallThick: G.wallThick,
    openingPx: STUNT.openingUnits * unitPx, segments: segs, ground: { top, gaps }, style,
    stunts: { loops: [], pads: [], kicks: [], hoops: [], slows: [] },
  };
}

export default class PanelArt extends Phaser.Scene {
  private q = new URLSearchParams(location.search);
  private styleI = Math.max(0, STYLES.indexOf((this.q.get('style') as StyleId) ?? 'stairs'));
  private themeI = Math.max(0, THEMES.indexOf((this.q.get('theme') as ThemeId) ?? 'toyroom'));
  private featI = Math.max(0, FEATS.indexOf((this.q.get('feature') as FeatureId) ?? 'loop'));
  private maxH = Number(this.q.get('max') ?? 9);
  private start = Number(this.q.get('start') ?? 3);
  private delta = Number(this.q.get('delta') ?? 4);
  private opening = Number(this.q.get('open') ?? this.start + this.delta);
  private split = this.q.get('split') === '1';
  private carOn = this.q.get('car') !== '0';
  private zoom = Number(this.q.get('zoom') ?? 0);
  private view?: PanelView;
  private feats: { seg: Segment; view: FeatureView }[] = [];
  private backdrop?: { destroy(): void };
  private geom!: PanelGeometry;
  private car!: Phaser.GameObjects.Rectangle;
  private carT = 0;
  private resultPending: 'hit' | 'pass' | null = null;
  private help!: HTMLDivElement;
  private cam2?: Phaser.Cameras.Scene2D.Camera;

  constructor() { super('PanelArt'); }

  create(): void {
    void startStuntPaint();
    this.help = document.createElement('div');
    this.help.style.cssText = 'position:fixed;left:8px;top:8px;color:#fff;font:14px monospace;background:#0008;padding:4px 8px;pointer-events:none;white-space:pre';
    document.body.appendChild(this.help);
    this.events.once('shutdown', () => this.help.remove());
    this.car = this.add.rectangle(0, 0, 150, 70, 0xffffff).setStrokeStyle(5, 0x1b1b3a).setOrigin(0.5, 1).setDepth(DEPTH.car);
    const kb = this.input.keyboard!;
    const on = (k: string, fn: () => void) => kb.on(`keydown-${k}`, fn);
    on('ONE', () => { this.styleI = 0; this.rebuild(); }); on('TWO', () => { this.styleI = 1; this.rebuild(); }); on('THREE', () => { this.styleI = 2; this.rebuild(); });
    on('T', () => { this.themeI = (this.themeI + 1) % THEMES.length; this.rebuild(); });
    on('F', () => { this.featI = (this.featI + 1) % FEATS.length; this.rebuild(); });
    on('W', () => { this.opening = Math.min(this.maxH, this.opening + 1); this.view?.setOpening(this.opening); });
    on('S', () => { this.opening = Math.max(0, this.opening - 1); this.view?.setOpening(this.opening); });
    on('Z', () => this.setZoom(this.zoom * 0.85)); on('X', () => this.setZoom(this.zoom / 0.85));
    on('H', () => { this.carT = 0; });
    on('P', () => { this.split = !this.split; this.layoutCameras(); });
    on('R', () => this.view?.setFocus('ramp')); on('O', () => this.view?.setFocus('opening')); on('N', () => this.view?.setFocus('none'));
    this.rebuild();
    const f = this.q.get('focus');
    if (f === 'opening' || f === 'ramp') this.view?.setFocus(f);
    if (this.q.get('hit') === '1' || this.q.get('pass') === '1') this.time.delayedCall(Number(this.q.get('at') ?? 1500), () => {
      const L = this.geom.exitWallX, y = this.geom.groundY - (this.start + this.delta) * this.geom.unitPx - 60;
      if (this.q.get('hit') === '1') this.view?.hitWall(L, y); else this.view?.passWall();
    });
  }

  private fitZoom(): number {
    const g = this.geom, viewW = this.split ? 960 : 1920;
    return Phaser.Math.Clamp(Math.min(viewW / (g.width + 700), 1080 / ((this.maxH + 3.5) * g.unitPx)), 0.32, 1.1);
  }
  private setZoom(z: number): void {
    this.zoom = Phaser.Math.Clamp(z, 0.32, 1.1);
    this.layoutCameras();
  }

  private layoutCameras(): void {
    const g = this.geom, cam = this.cameras.main;
    if (!this.zoom) this.zoom = this.fitZoom();
    const cx = (g.entryWallX + g.exitWallX) / 2, cy = g.groundY - ((this.maxH + 1) / 2) * g.unitPx;
    cam.setViewport(0, 0, this.split ? 960 : 1920, 1080).setZoom(this.zoom).centerOn(cx, cy);
    if (this.split) {
      this.cam2 ??= this.cameras.add(960, 0, 960, 1080);
      this.cam2.setViewport(960, 0, 960, 1080).setZoom(this.zoom).centerOn(g.exitWallX - 300 / this.zoom, cy).setVisible(true);
      cam.centerOn(g.entryWallX + 300 / this.zoom, cy);
    } else this.cam2?.setVisible(false);
    this.view?.setZoom(this.zoom);
    this.help.textContent = `style ${STYLES[this.styleI]} (1/2/3)  theme ${THEMES[this.themeI]} (T)  feature ${FEATS[this.featI]} (F)  opening ${this.opening} (W/S)  zoom ${this.zoom.toFixed(2)} (Z/X)  H run  P split  R/O/N focus`;
  }

  private rebuild(): void {
    this.view?.destroy(); this.backdrop?.destroy(); this.feats.forEach((f) => f.view.destroy()); this.feats = [];
    const style = STYLES[this.styleI], f = FEATS[this.featI];
    const list: FeatureId[] = f === 'none' ? [] : f === 'all' ? ['loop', 'snow', 'water', 'hoops', 'mud'] : [f];
    const h1 = Phaser.Math.Clamp(this.start + this.delta, 0, this.maxH);
    this.geom = makeGeometry(style, list, this.maxH, this.start, h1);
    const eq = { start: this.start, op: (this.delta >= 0 ? '+' : '-') as '+' | '-', operand: Math.abs(this.delta), result: h1 };
    const panel: Panel = { index: 0, problem: { ask: 'result', eq, initial: { kind: 'number', value: Math.min(this.maxH, this.opening) }, min: 0, max: this.maxH }, style, features: list, theme: THEMES[this.themeI], seed: 7 };
    this.backdrop = buildBackdrop(this, panel.theme, this.geom, panel.seed);
    this.view = buildPanel(this, panel, this.geom, this.maxH);
    this.view.setOpening(this.opening);
    for (const seg of this.geom.segments) if (seg.kind === 'feature') this.feats.push({ seg, view: FEATURE_ART[seg.feature!](this, seg, this.geom, panel.seed + this.feats.length) });
    this.carT = 0;
    this.layoutCameras();
  }

  private pathAt(x: number): { x: number; y: number; seg: number; u: number } {
    const g = this.geom, top = g.ground.top;
    let y = top[0].y;
    for (let i = 1; i < top.length; i++) if (x <= top[i].x) { const a = top[i - 1], b = top[i]; y = b.x === a.x ? b.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); break; } else y = top[i].y;
    const si = Math.max(0, g.segments.findIndex((s) => x >= s.x0 && x <= s.x1));
    const s = g.segments[si];
    return { x, y, seg: si, u: (x - s.x0) / (s.x1 - s.x0) };
  }

  update(_t: number, dtMs: number): void {
    const dt = Math.min(dtMs / 1000, 0.05), g = this.geom;
    this.view?.update(dt);
    this.feats.forEach((f) => f.view.update(dt));
    this.car.setVisible(this.carOn);
    if (!this.carOn) return;
    this.carT += dt;
    const x0 = g.entryWallX + 40, x1 = g.exitWallX - 20, x = Math.min(x1, x0 + this.carT * 420);
    let p = this.pathAt(x);
    const seg = g.segments[p.seg];
    if (seg.kind === 'feature' && seg.feature === 'loop') {
      const R = STUNT_GEOM.loopRadius, th = Math.PI * 2 * Phaser.Math.Clamp((p.u - 0.3) / 0.4, 0, 1);
      p = { ...p, x: p.x + R * Math.sin(th), y: p.y - R * (1 - Math.cos(th)) };
    }
    if (seg.kind === 'feature' && seg.feature === 'hoops') p = { ...p, y: p.y - Math.sin(Math.PI * p.u) * 70 };
    this.car.setPosition(p.x, p.y);
    if (seg.kind === 'feature') {
      const sample: PathSample = { t: this.carT, x: p.x, y: p.y, angle: 0, airborne: false, segment: p.seg };
      this.feats.find((f) => f.seg === seg)?.view.carAt(p.u, sample);
    }
    if (x >= x1 && this.resultPending === null) {
      this.resultPending = this.opening === this.start + this.delta ? 'pass' : 'hit';
      if (this.resultPending === 'pass') this.view?.passWall(); else this.view?.hitWall(g.exitWallX, p.y - 30);
      this.time.delayedCall(1800, () => { this.resultPending = null; this.carT = 0; });
    }
  }
}
