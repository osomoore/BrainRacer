/**
 * Dev scene for the panel/feature/backdrop art, on REAL geometry: `stunt.html?dev=PanelArt`
 * Builds a hand-made Panel, `panelGeometry` (logic) and a `planRun` result; a car marker follows the planned samples so
 * feature reactions fire exactly as in the game. Fixed zoom = `paneZoom` (about 0.5).
 * Keys: 1/2/3/4 style (curve/jump/booster/bouncer), T theme, F feature, W/S opening, Z/X zoom, H replay, R/O/N focus.
 * URL: style=curve|jump|booster|bouncer, feature=none|all|hill,gap,loop,... (comma list), theme, start, delta, max, open,
 * zoom (override), cam=follow|aim|fit, t=<seconds> (freeze the run there), car=0|1, focus=opening|ramp,
 * hit=1|pass=1, on=<feature> (centre the camera on it), art=shapes. Presets: feature=water,mud,bumps,kicker (any comma list; F cycles singles + presets).
 */
import Phaser from 'phaser';
import { STUNT } from '../config';
import { buildBackdrop, buildPanel, FEATURE_ART } from '../art';
import { startStuntPaint } from '../art/paint/painted';
import { type PanelView, type FeatureView, DEPTH } from '../core/runtime';
import type { FeatureId, Panel, PanelGeometry, PathSample, RunPlan, Segment, StyleId, ThemeId, ViewFrame } from '../core/types';
import { frameAim, frameFollow, paneZoom } from '../logic/camera';
import { panelGeometry } from '../logic/geometry';
import { planRun } from '../logic/run';

const STYLES: StyleId[] = ['jump', 'booster', 'bouncer', 'cannon'];
const THEMES: ThemeId[] = ['toyroom', 'desert', 'snowpeak', 'beach', 'night'];
const ALL: FeatureId[] = ['hill', 'dip', 'gap', 'bounce', 'loop', 'hoops', 'water', 'snow', 'mud', 'bumps', 'kicker', 'flip', 'wire'];
/** Presets cycled with F (any comma list also works in the URL: feature=water,mud,bumps,kicker). */
const PRESETS = ['water,mud', 'bumps,kicker', 'water,mud,bumps,kicker'];
const FEATS: string[] = ['none', ...ALL, ...PRESETS, 'all'];

export default class PanelArt extends Phaser.Scene {
  private q = new URLSearchParams(location.search);
  private styleI = Math.max(0, STYLES.indexOf((this.q.get('style') as StyleId) ?? 'curve'));
  private themeI = Math.max(0, THEMES.indexOf((this.q.get('theme') as ThemeId) ?? 'toyroom'));
  private featQ = this.q.get('feature') ?? 'hill';
  private featI = Math.max(0, FEATS.indexOf(this.featQ));
  private maxH = Number(this.q.get('max') ?? 9);
  private start = Number(this.q.get('start') ?? 3);
  private delta = Number(this.q.get('delta') ?? 4);
  private opening = Number(this.q.get('open') ?? this.start + this.delta);
  private carOn = this.q.get('car') !== '0';
  private cam = this.q.get('cam') ?? 'follow';
  private freeze = this.q.get('t') !== null ? Number(this.q.get('t')) : null;
  private zoomOverride = Number(this.q.get('zoom') ?? 0);
  private view?: PanelView;
  private feats: { seg: Segment; view: FeatureView }[] = [];
  private backdrop?: { destroy(): void };
  private geom!: PanelGeometry;
  private panel!: Panel;
  private plan!: RunPlan;
  private car!: Phaser.GameObjects.Rectangle;
  private clock = 0;
  private fed = -1;
  private frame!: ViewFrame;
  private help!: HTMLDivElement;

  constructor() { super('PanelArt'); }

  create(): void {
    void startStuntPaint();
    this.help = document.createElement('div');
    this.help.style.cssText = 'position:fixed;left:8px;top:8px;color:#fff;font:14px monospace;background:#0008;padding:4px 8px;pointer-events:none;white-space:pre;z-index:5';
    document.body.appendChild(this.help);
    this.events.once('shutdown', () => this.help.remove());
    const carH = STUNT.carFitUnits * STUNT.unitPx;
    this.car = this.add.rectangle(0, 0, carH * 1.6, carH, 0xffffff).setStrokeStyle(5, 0x1b1b3a).setOrigin(0.5, 1).setDepth(DEPTH.car);
    const kb = this.input.keyboard!;
    const on = (k: string, fn: () => void) => kb.on(`keydown-${k}`, fn);
    STYLES.forEach((_, i) => on(['ONE', 'TWO', 'THREE', 'FOUR'][i], () => { this.styleI = i; this.rebuild(); }));
    on('T', () => { this.themeI = (this.themeI + 1) % THEMES.length; this.rebuild(); });
    on('F', () => { this.featI = (this.featI + 1) % FEATS.length; this.featQ = FEATS[this.featI]; this.rebuild(); });
    on('W', () => { this.opening = Math.min(this.maxH, this.opening + 1); this.view?.setOpening(this.opening); this.replan(); });
    on('S', () => { this.opening = Math.max(0, this.opening - 1); this.view?.setOpening(this.opening); this.replan(); });
    on('Z', () => { this.zoomOverride = (this.zoomOverride || this.frame.zoom) * 0.85; });
    on('X', () => { this.zoomOverride = (this.zoomOverride || this.frame.zoom) / 0.85; });
    on('H', () => { this.clock = 0; this.fed = -1; });
    on('R', () => this.view?.setFocus('ramp')); on('O', () => this.view?.setFocus('opening')); on('N', () => this.view?.setFocus('none'));
    this.rebuild();
    const f = this.q.get('focus');
    if (f === 'opening' || f === 'ramp') this.view?.setFocus(f);
    if (this.q.get('hit') === '1' || this.q.get('pass') === '1') this.time.delayedCall(Number(this.q.get('at') ?? 1500), () => {
      const L = this.geom.exitWallX, y = this.geom.groundY - (this.start + this.delta) * this.geom.unitPx - 60;
      if (this.q.get('hit') === '1') this.view?.hitWall(L, y); else this.view?.passWall();
    });
  }

  private featureList(): FeatureId[] {
    if (this.featQ === 'none') return [];
    if (this.featQ === 'all') return ALL;
    return this.featQ.split(',').filter((f): f is FeatureId => (ALL as string[]).includes(f));
  }

  private replan(): void {
    this.plan = planRun(this.panel, this.geom, { kind: 'number', value: this.opening });
    this.clock = 0; this.fed = -1;
  }

  private rebuild(): void {
    this.view?.destroy(); this.backdrop?.destroy(); this.feats.forEach((f) => f.view.destroy()); this.feats = [];
    const style = STYLES[this.styleI], list = this.featureList();
    const h1 = Phaser.Math.Clamp(this.start + this.delta, 0, this.maxH);
    const eq = { start: this.start, op: (this.delta >= 0 ? '+' : '-') as '+' | '-', operand: Math.abs(this.delta), result: h1 };
    this.panel = { index: 0, problem: { ask: 'result', eq, initial: { kind: 'number', value: Math.min(this.maxH, this.opening) }, min: 0, max: this.maxH }, style, features: list, mathAt: 0, theme: THEMES[this.themeI], seed: 7 };
    this.geom = panelGeometry(this.panel, h1 - this.start, { originX: 300, groundY: 1400, maxHeight: this.maxH });
    this.backdrop = buildBackdrop(this, this.panel.theme, this.geom, this.panel.seed);
    this.view = buildPanel(this, this.panel, this.geom, this.maxH);
    this.view.setOpening(this.opening);
    this.geom.segments.forEach((seg) => { if (seg.kind === 'feature') this.feats.push({ seg, view: FEATURE_ART[seg.feature!](this, seg, this.geom, this.panel.seed + this.feats.length, this.panel.theme) }); });
    this.replan();
    const pane = { w: STUNT.width, h: STUNT.height };
    this.frame = frameAim(this.geom, [], pane);
    this.applyCamera(0);
  }

  private sampleAt(t: number): PathSample {
    const s = this.plan.samples;
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m].t <= t) lo = m; else hi = m; }
    return t >= s[hi].t ? s[hi] : s[lo];
  }

  private applyCamera(dt: number): void {
    const pane = { w: STUNT.width, h: STUNT.height }, g = this.geom, cam = this.cameras.main;
    const sample = this.sampleAt(this.clock);
    let f: ViewFrame;
    if (this.cam === 'aim') f = frameAim(g, [], pane);
    else if (this.cam === 'fit') {
      const zoom = this.zoomOverride || Math.min(pane.w / (g.width + 400), pane.h / ((this.maxH + 5) * g.unitPx));
      f = { zoom, centerX: (g.entryWallX + g.exitWallX) / 2, centerY: g.groundY - ((this.maxH + 1) / 2) * g.unitPx };
    } else f = dt === 0 ? { ...frameFollow(sample, g, [], pane, this.frame, 100) } : frameFollow(sample, g, [], pane, this.frame, dt);
    if (this.zoomOverride && this.cam !== 'fit') f = { ...f, zoom: this.zoomOverride };
    // on=<feature>: look at that feature's segment (for close-up screenshots), with the car still following the plan.
    const on = this.q.get('on'), onSeg = on ? g.segments.find((m) => m.feature === on) : undefined;
    if (onSeg) f = { ...f, centerX: (onSeg.x0 + onSeg.x1) / 2, centerY: Math.min(...g.ground.top.filter((p) => p.x >= onSeg.x0 && p.x <= onSeg.x1).map((p) => p.y), g.groundY) - 160 };
    this.frame = f;
    cam.setViewport(0, 0, pane.w, pane.h).setZoom(f.zoom).centerOn(f.centerX, f.centerY);
    this.view?.setZoom(f.zoom);
    this.help.textContent = `style ${STYLES[this.styleI]} (1-4)  theme ${THEMES[this.themeI]} (T)  feature ${this.featQ} (F)  opening ${this.opening} (W/S)  zoom ${f.zoom.toFixed(2)} (Z/X; paneZoom ${paneZoom(pane, g.unitPx).toFixed(2)})  cam ${this.cam}  H replay  R/O/N focus  ${this.plan.outcome.pass ? 'PASS' : 'CRASH'}`;
  }

  update(_t: number, dtMs: number): void {
    const dt = Math.min(dtMs / 1000, 0.05);
    this.view?.update(dt);
    this.feats.forEach((f) => f.view.update(dt));
    this.car.setVisible(this.carOn);
    if (this.freeze === null) this.clock += dt;
    else this.clock = this.freeze;
    const end = this.plan.duration + 1.2;
    if (this.freeze === null && this.clock > end) { this.clock = 0; this.fed = -1; }
    const s = this.sampleAt(this.clock);
    // Feed every sample up to now to the feature views (so a landing between frames still dusts).
    if (this.clock < this.fed) this.fed = -1;
    for (const p of this.plan.samples) {
      if (p.t <= this.fed || p.t > this.clock) continue;
      (this.view as { carAt?(s: PathSample): void } | undefined)?.carAt?.(p);
      const seg = this.geom.segments[p.segment];
      if (seg?.kind === 'feature') this.feats.find((f) => f.seg === seg)?.view.carAt((p.x - seg.x0) / (seg.x1 - seg.x0), p);
    }
    this.fed = this.clock;
    this.car.setPosition(s.x, s.y).setRotation(s.angle + (s.spin ?? 0));
    this.applyCamera(dt);
    if (this.clock >= this.plan.duration && this.plan.impact && !this.hit) { this.hit = true; this.view?.hitWall(this.geom.exitWallX, s.y - 30); }
    if (this.clock < 0.2) this.hit = false;
  }
  private hit = false;
}

