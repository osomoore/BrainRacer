/**
 * One player's pane: its own world (offset in y so panes never see each other), a world camera between the HUD bars,
 * a HUD camera, the current panel view, the car, and the flow (pick level -> aim -> run -> pass/crash -> finish).
 */
import Phaser from 'phaser';
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import type { WorkshopAudio } from '../../workshop/core/runtime';
import { playWorkshopSfx } from '../../workshop/audio';
import { Button } from '../../workshop/ui/Button';
import { makeText } from '../../workshop/ui/style';
import { buildBackdrop, buildPanel, FEATURE_ART } from '../art';
import { createStuntCar } from '../art/car';
import { STUNT, STUNT_LEVELS, STUNT_PLAY } from '../config';
import type { FeatureView, StuntCar, PanelView } from '../core/runtime';
import { LEVEL_IDS, type EntryAction, type LevelId, type Op, type PanelGeometry, type Place, type RunPlan, type StuntPlayerSave, type Track, type ViewFrame } from '../core/types';
import { carHalfLen, frameAim, frameFollow, generateTrack, loadStuntSave, nextUnlock, panelGeometry, PROBLEM_KINDS, saveStuntSave, simulate, starsForTrack } from '../logic';
import { AnswerHud } from '../hud/AnswerHud';
import { adjust, answerFor, currentPanel, launch, liveOpening, liveRampDelta, rampLabel, runDone, setAnswer, startFlow, type FlowState, type LaunchFrom } from './flow';
import { applyEntry } from '../logic';

export interface PaneRect { x: number; y: number; w: number; h: number }
export interface PaneOptions { index: number; rect: PaneRect; device: DeviceId; profileId: string; name: string; level?: LevelId; seed?: number; audio: WorkshopAudio }

type Mode = 'pick' | 'aim' | 'run' | 'busy' | 'done';

const LEVEL_LABEL: Record<LevelId, string> = { starter: 'Starter', easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export class Pane {
  readonly device: DeviceId;
  private readonly worldCam: Phaser.Cameras.Scene2D.Camera;
  private readonly hudCam: Phaser.Cameras.Scene2D.Camera;
  private readonly hudX: number;
  private readonly hudY: number;
  private readonly groundY: number;
  private readonly hud: AnswerHud;
  private save: StuntPlayerSave;
  private mode: Mode = 'pick';
  private flow: FlowState | null = null;
  private track: Track | null = null;
  private seed: number;
  /** Panels stay built side by side (panel i starts where panel i-1 ends): geometry, view, features, backdrop. */
  private geoms: PanelGeometry[] = [];
  private views: PanelView[] = [];
  private backdrops: { destroy(): void }[] = [];
  /** Feature reactions (trampoline squash, splashes, hoop sparkles, landing dust) per panel view, by segment. */
  private readonly feats = new Map<PanelView, { segment: number; v: FeatureView }[]>();
  private lastFed = -1;
  /** The launched run: one leg per panel driven, with its time offset in the chain. */
  private legs: { index: number; plan: RunPlan; t0: number; passed: boolean; bonus: boolean }[] = [];
  private legI = 0;
  private car: StuntCar;
  private frame: ViewFrame = { zoom: 0.6, centerX: 0, centerY: 0 };
  private targetFrame: ViewFrame | null = null;
  private runT = 0;
  private runEnd = 0;
  private lastLand = -1;
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private pickCursor = 0;
  private pickButtons: Button[] = [];
  private stopEngine: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly o: PaneOptions) {
    this.device = o.device;
    const { rect } = o;
    this.groundY = o.index * STUNT.paneWorldOffset;
    this.hudX = STUNT_PLAY.hudOrigin.x + o.index * 4000;
    this.hudY = STUNT_PLAY.hudOrigin.y;
    // The track fills the whole pane; the HUD floats over it.
    this.worldCam = scene.cameras.add(rect.x, rect.y, rect.w, rect.h).setBackgroundColor('#8fd3ff');
    this.hudCam = scene.cameras.add(rect.x, rect.y, rect.w, rect.h);
    this.hudCam.setScroll(this.hudX, this.hudY);
    this.save = loadStuntSave(o.profileId);
    // Each player gets their own track (a fixed seed still differs per pane).
    this.seed = ((o.seed ?? (Date.now() & 0x7fffffff)) + o.index * 7919) >>> 0;
    this.hud = new AnswerHud(scene, this.hudX, this.hudY, rect.w, rect.h, o.device, {
      onDigit: (place, action) => this.digit(place, action),
      onOperator: (op) => this.operator(op),
      onGo: () => this.go('panel'),
      onRunAll: () => this.go('all'),
      onMenu: () => this.openPick(),
    });
    this.hud.setStars(this.save.stars);
    this.car = createStuntCar(scene, { model: this.save.car, fitHeight: STUNT.carFitUnits * STUNT.unitPx });
    this.car.root.setVisible(false);
    if (o.level) this.startTrack(o.level);
    else this.openPick();
  }

  /** World camera viewport size, for framing. */
  private paneSize(): { w: number; h: number } { return { w: this.worldCam.width, h: this.worldCam.height }; }

  // ------------------------------------------------------------------ input

  /** Back on the level picker with no track running leaves the game. */
  wantsQuit(): boolean { return this.mode === 'pick' && !this.track; }

  action(a: DeviceAction): void {
    if (this.mode === 'pick') { this.pickAction(a); return; }
    if (this.mode === 'done') { if (a === 'confirm') this.nextTrack(); else if (a === 'back' || a === 'menu') this.openPick(); return; }
    if (a === 'menu') { this.openPick(); return; }
    if (this.mode !== 'aim' || !this.flow) return;
    if (a === 'confirm') { this.go('panel'); return; }
    if (a === 'topFace') { this.go('all'); return; }
    if (a === 'left' || a === 'right' || a === 'up' || a === 'down') this.applyAdjust(a);
  }

  private applyAdjust(a: EntryAction): void {
    if (!this.flow) return;
    const next = adjust(this.flow, a);
    if (next === this.flow) return;
    this.flow = next;
    this.hud.flash(a);
    this.o.audio.sfx(a === 'left' || a === 'right' ? 'select' : 'click', { rate: a === 'up' ? 1.15 : 1 });
    this.refreshAnswer();
  }

  private digit(place: Place, action: 'up' | 'down'): void {
    if (this.mode !== 'aim' || !this.flow?.entry) return;
    let entry = this.flow.entry;
    // Select the tapped place first (left = tens, right = ones), then move it.
    while (entry.places > 1 && entry.place !== place) entry = applyEntry(entry, place === 1 ? 'left' : 'right');
    this.flow = { ...this.flow, entry };
    this.applyAdjust(action);
    this.refreshAnswer();
  }

  private operator(op: Op): void {
    if (this.mode !== 'aim' || !this.flow) return;
    this.flow = setAnswer(this.flow, { kind: 'operator', op }, null);
    this.o.audio.sfx('click');
    this.refreshAnswer();
  }

  // ------------------------------------------------------------------ level pick

  private openPick(): void {
    if (this.mode === 'run' || this.mode === 'busy') return;
    this.clearOverlay();
    this.mode = 'pick';
    this.pickCursor = Math.max(0, LEVEL_IDS.indexOf(this.save.level));
    const { w, h } = this.o.rect;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.overlay.push(g); return g; };
    add(this.scene.add.rectangle(this.hudX + w / 2, this.hudY + h / 2, w, h, 0x14213d, 0.92));
    add(makeText(this.scene, this.hudX + w / 2, this.hudY + 150, `${this.o.name}, pick a track`, { size: 64, color: 0xffd43b, stroke: 8 }));
    const cols = w >= 1400 ? 4 : 2;
    const bw = cols === 4 ? 380 : 400, bh = 200;
    this.pickButtons = LEVEL_IDS.map((id, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const rows = Math.ceil(LEVEL_IDS.length / cols);
      const x = this.hudX + w / 2 + (col - (cols - 1) / 2) * (bw + 40);
      const y = this.hudY + h / 2 + (row - (rows - 1) / 2) * (bh + 40);
      const spec = STUNT_LEVELS[id];
      const sub = spec.maxHeight >= 10 ? 'up to 19' : 'up to 9';
      return add(new Button(this.scene, { x, y, w: bw, h: bh, label: LEVEL_LABEL[id], sub, fontSize: 64,
        color: [0xbdf2c4, 0xfff1a8, 0xffd2a8, 0xffb3c0][i], onClick: () => this.pickLevel(id) }));
    });
    this.focusPick();
  }

  private focusPick(): void { this.pickButtons.forEach((b, i) => b.setFocused(i === this.pickCursor)); }

  private pickAction(a: DeviceAction): void {
    const cols = this.o.rect.w >= 1400 ? 4 : 2;
    const n = this.pickButtons.length;
    if (a === 'left') this.pickCursor = Math.max(0, this.pickCursor - 1);
    else if (a === 'right') this.pickCursor = Math.min(n - 1, this.pickCursor + 1);
    else if (a === 'up') this.pickCursor = Math.max(0, this.pickCursor - cols);
    else if (a === 'down') this.pickCursor = Math.min(n - 1, this.pickCursor + cols);
    else if (a === 'confirm') { this.pickLevel(LEVEL_IDS[this.pickCursor]); return; }
    else if (a === 'back' && this.track) { this.clearOverlay(); this.mode = this.flow?.phase === 'finish' ? 'done' : 'aim'; return; }
    this.focusPick();
    this.o.audio.sfx('select');
  }

  private pickLevel(level: LevelId): void {
    this.o.audio.sfx('click');
    this.save = { ...this.save, level };
    saveStuntSave(this.o.profileId, this.save);
    this.startTrack(level);
  }

  private clearOverlay(): void {
    for (const g of this.overlay) g.destroy();
    this.overlay = [];
    this.pickButtons = [];
  }

  // ------------------------------------------------------------------ track and panels

  private startTrack(level: LevelId): void {
    this.clearOverlay();
    this.seed = (this.seed + 1) >>> 0;
    this.track = generateTrack(this.seed, level);
    this.flow = startFlow(this.track);
    this.dropAllPanels();
    this.showCurrent(true);
    this.o.audio.music('raceRun');
  }

  private nextTrack(): void {
    if (!this.track) return;
    this.startTrack(this.track.level);
  }

  private placement(originX: number): { originX: number; groundY: number; maxHeight: number } {
    return { originX, groundY: this.groundY, maxHeight: this.track!.maxHeight };
  }

  /** Ramp delta panel i is drawn/driven with (solved, live current, or the unset next one). */
  private deltaFor(i: number): number {
    const p = this.track!.panels[i].problem;
    return PROBLEM_KINDS[p.ask].evaluate(p, answerFor(this.flow!, i)).rampDelta;
  }

  /** Build panels 0..upto (each starts where the previous one ends). Existing ones are kept. */
  private ensureBuilt(upto: number): void {
    const n = this.track!.panels.length;
    for (let i = this.geoms.length; i <= Math.min(upto, n - 1); i++) {
      const panel = this.track!.panels[i];
      const originX = i === 0 ? 0 : this.geoms[i - 1].nextOriginX;
      const geom = panelGeometry(panel, this.deltaFor(i), this.placement(originX));
      this.geoms[i] = geom;
      this.backdrops[i] = buildBackdrop(this.scene, panel.theme, geom, panel.seed);
      const view = buildPanel(this.scene, panel, geom, this.track!.maxHeight);
      this.views[i] = view;
      this.feats.set(view, geom.segments.flatMap((seg, segment) => seg.kind === 'feature' && seg.feature
        ? [{ segment, v: FEATURE_ART[seg.feature](this.scene, seg, geom, panel.seed + segment) }] : []));
      const p = panel.problem, ans = answerFor(this.flow!, i);
      view.setOpening(PROBLEM_KINDS[p.ask].evaluate(p, ans).opening);
      view.setRampLabel(PROBLEM_KINDS[p.ask].rampLabel(p, ans));
      view.setFocus('none');
    }
  }

  private dropAllPanels(): void {
    for (const v of this.views) this.dropView(v);
    for (const b of this.backdrops) b.destroy();
    this.geoms = []; this.views = []; this.backdrops = [];
  }

  /** First sample position of panel i (where the car waits / rebuilds). */
  private startOf(i: number): { x: number; y: number } {
    const g = this.geoms[i];
    const seg = g.segments[0];
    return { x: seg.x0 + Math.min(carHalfLen(g), seg.x1 - seg.x0), y: g.groundY - seg.h0 * g.unitPx };
  }

  /** Aim at the current panel (the next one is already built ahead of it). */
  private showCurrent(snap: boolean): void {
    const flow = this.flow!;
    const k = flow.index;
    this.ensureBuilt(k + 1);
    const panel = currentPanel(flow);
    this.hud.setPanel(panel, k, flow.track.panels.length);
    this.hud.setRunAll(k > 0);
    this.hud.intro();
    const start = this.startOf(k);
    this.car.root.setVisible(true);
    if (snap) this.car.park(start.x, start.y);
    this.mode = 'aim';
    this.hud.setEnabled(true);
    this.refreshAnswer(snap);
  }

  private get geom(): PanelGeometry | null { return this.flow ? this.geoms[this.flow.index] ?? null : null; }
  private get view(): PanelView | null { return this.flow ? this.views[this.flow.index] ?? null : null; }

  private heightsFor(i: number): number[] {
    const p = this.track!.panels[i].problem;
    const ans = answerFor(this.flow!, i);
    const out = PROBLEM_KINDS[p.ask].evaluate(p, ans);
    return [p.eq.start, out.opening, p.eq.start + out.rampDelta].map((h) => Math.max(0, Math.min(this.track!.maxHeight, h)));
  }

  private aimHeights(): number[] { return this.heightsFor(this.flow!.index); }

  private refreshAnswer(snap = false): void {
    const flow = this.flow;
    const view = this.view;
    if (!flow || !view || !this.geom) return;
    const k = flow.index;
    const panel = currentPanel(flow);
    if (panel.problem.ask !== 'result') {
      this.geoms[k] = panelGeometry(panel, liveRampDelta(flow), this.placement(this.geom.originX));
      view.setGeometry(this.geoms[k]);
    }
    view.setOpening(liveOpening(flow));
    view.setRampLabel(rampLabel(flow));
    view.setFocus(panel.problem.ask === 'result' ? 'opening' : 'ramp');
    this.hud.setAnswer(flow.answer, flow.entry);
    this.targetFrame = frameAim(this.geom, this.aimHeights(), this.paneSize());
    if (snap) {
      // Start on the car, then the aim framing pans over to the gate: the kid sees the whole route once.
      const start = this.startOf(k);
      const visW = this.o.rect.w / this.targetFrame.zoom;
      this.frame = { ...this.targetFrame, centerX: Math.min(this.targetFrame.centerX, start.x + visW * 0.3) };
    }
  }

  // ------------------------------------------------------------------ run

  /** GO = just this panel; Run all = every solved panel from the start, then this one. A pass keeps going into the
   *  next panel (most likely crashing at its unset gate). */
  private go(from: LaunchFrom): void {
    if (this.mode !== 'aim' || !this.flow || !this.geom) return;
    if (from === 'all' && this.flow.index === 0) from = 'panel';
    this.flow = launch(this.flow, from);
    this.ensureBuilt(this.flow.index + 1);
    // Plan the legs: each starts with the speed the previous one carried through its gate.
    this.legs = [];
    let t0 = 0, speed: number | undefined;
    for (const leg of this.flow.legs) {
      const g = this.geoms[leg.index];
      const plan = simulate(g, leg.outcome, { startSpeed: speed });
      this.legs.push({ index: leg.index, plan, t0, passed: false, bonus: leg.bonus });
      t0 += plan.duration;
      const s = plan.samples, n = s.length;
      speed = n > 1 ? Math.hypot(s[n - 1].x - s[n - 2].x, s[n - 1].y - s[n - 2].y) / Math.max(1e-6, s[n - 1].t - s[n - 2].t) : undefined;
      if (!leg.outcome.pass) break;
    }
    this.runEnd = t0;
    this.runT = 0;
    this.legI = -1;
    this.lastLand = -1;
    this.mode = 'run';
    this.targetFrame = null;
    this.hud.setEnabled(false);
    this.hud.flash('go');
    this.view?.setFocus('none');
    const first = this.legs[0].plan.samples[0];
    if (from === 'all') {
      // Run all starts back at the beginning of the track.
      this.car.park(first.x, first.y);
      this.frame = { ...this.frame, centerX: first.x + (this.o.rect.w / this.frame.zoom) * 0.3 };
    }
    this.o.audio.sfx('engineRev');
    this.stopEngine = this.o.audio.loop('engine', { volume: 0.5 });
  }

  /** Destroy a panel view and its feature views. */
  private dropView(view: PanelView | null): void {
    if (!view) return;
    for (const f of this.feats.get(view) ?? []) f.v.destroy();
    this.feats.delete(view);
    view.destroy();
  }

  update(dt: number): void {
    for (const v of this.views) v.update(dt);
    for (const list of this.feats.values()) for (const f of list) f.v.update(dt);
    if (this.mode === 'run' && this.legs.length) this.stepRun(dt);
    else if (this.targetFrame) {
      const a = 1 - Math.exp(-dt / (STUNT_PLAY.frameSec / 3));
      this.frame = {
        zoom: this.frame.zoom + (this.targetFrame.zoom - this.frame.zoom) * a,
        centerX: this.frame.centerX + (this.targetFrame.centerX - this.frame.centerX) * a,
        centerY: this.frame.centerY + (this.targetFrame.centerY - this.frame.centerY) * a,
      };
    }
    this.worldCam.setZoom(this.frame.zoom).centerOn(this.frame.centerX, this.frame.centerY);
    for (const v of this.views) v.setZoom(this.frame.zoom);
    if (this.geom) {
      // Gate controls stay right under the exit wall as the camera pans.
      const left = this.frame.centerX - this.o.rect.w / (2 * this.frame.zoom);
      this.hud.placeUnderGate((this.geom.exitWallX + this.geom.wallThick / 2 - left) * this.frame.zoom);
    }
  }

  private stepRun(dt: number): void {
    this.runT = Math.min(this.runEnd, this.runT + dt);
    let li = this.legs.findIndex((l) => this.runT < l.t0 + l.plan.duration);
    if (li < 0) li = this.legs.length - 1;
    if (li !== this.legI) { this.legI = li; this.lastFed = -1; this.lastLand = -1; }
    const leg = this.legs[li];
    const plan = leg.plan;
    const geom = this.geoms[leg.index];
    const view = this.views[leg.index];
    const lt = this.runT - leg.t0;
    const i = Math.min(plan.samples.length - 1, Math.floor(lt * (plan.samples.length - 1) / Math.max(1e-6, plan.duration)));
    const s = plan.samples[i];
    this.car.pose(s);
    // Feed every sample since the last frame to the feature views (landings between frames still puff).
    const list = this.feats.get(view) ?? [];
    for (let k = this.lastFed + 1; k <= i; k++) {
      const q = plan.samples[k];
      view.carAt?.(q);
      const f = list.find((x) => x.segment === q.segment);
      if (f) { const seg = geom.segments[q.segment]; f.v.carAt((q.x - seg.x0) / Math.max(1, seg.x1 - seg.x0), q); }
    }
    this.lastFed = i;
    if (s.land && i !== this.lastLand) {
      this.lastLand = i;
      if (s.land > 0.15) playWorkshopSfx(this.o.audio, s.land > 0.5 ? 'thud' : 'land', { volume: Math.min(1, 0.4 + s.land) });
    }
    this.frame = frameFollow(s, geom, this.heightsFor(leg.index), this.paneSize(), this.frame, dt);
    if (plan.outcome.pass && !leg.passed && s.x >= geom.exitWallX + geom.wallThick / 2) {
      leg.passed = true;
      view.passWall();
      this.o.audio.sfx('whoosh');
      // The panel being solved: big success; the panels replayed in Run all just sparkle.
      if (leg.index === this.flow!.index) { this.hud.result(true); this.o.audio.sfx('cheer', { volume: 0.6 }); }
    }
    if (this.runT >= this.runEnd) void this.endRun();
  }

  private async endRun(): Promise<void> {
    this.mode = 'busy';
    this.stopEngine?.(); this.stopEngine = null;
    const last = this.legs[this.legs.length - 1];
    const geom = this.geoms[last.index];
    const view = this.views[last.index];
    const plan = last.plan;
    const solving = this.flow!.index;
    if (!plan.outcome.pass) {
      const hit = plan.impact ?? { x: geom.exitWallX, y: plan.samples[plan.samples.length - 1].y, vx: 500, vy: 0, t: 0 };
      view.hitWall(hit.x, hit.y);
      // The panel being solved shows its red result; the bonus crash into the next panel is just a crash.
      if (!last.bonus) this.hud.result(false);
      this.o.audio.sfx('crash');
      this.scene.time.delayedCall(180, () => this.o.audio.sfx('boing'));
      await this.car.scatter(hit.vx, hit.vy, this.debrisFloor(last.index, hit.y));
      this.flow = runDone(this.flow!);
      const k = this.flow.index;
      const start = this.startOf(k);
      this.o.audio.sfx('pop');
      await this.car.reassemble(start.x, start.y);
      if (!this.alive()) return;
      if (k !== solving) { this.showCurrent(false); return; } // solved: on to the next panel (it just crashed there)
      this.mode = 'aim';
      this.hud.setEnabled(true);
      this.hud.toBackground();
      this.refreshAnswer();
      return;
    }
    // The last leg passed: only the final panel ends a run on a pass.
    this.flow = runDone(this.flow!);
    await this.wait(STUNT_PLAY.passHold);
    if (!this.alive()) return;
    if (this.flow.phase === 'finish') { this.finish(); return; }
    this.showCurrent(false);
  }

  /** Where crash debris lands: the ground under the impact, or the pit floor under a gate jump. */
  private debrisFloor(i: number, impactY: number): number {
    const g = this.geoms[i];
    const ys = g.ground.top.filter((p) => p.x >= g.exitWallX - 400 && p.x <= g.exitWallX + 400).map((p) => p.y);
    const below = ys.length ? Math.max(...ys) : impactY;
    return g.style === 'gatejump' ? below + STUNT_PLAY.pitFloor : Math.max(impactY, Math.min(below, impactY + 2 * g.unitPx));
  }

  private finish(): void {
    const flow = this.flow!;
    const stars = starsForTrack(flow.firstTry, flow.track.panels.length);
    const unlock = nextUnlock(this.save);
    // A new cosmetic part goes straight onto the car (a garage to swap parts comes later).
    const car = unlock ? { ...this.save.car, [unlock.split('.')[0]]: unlock } : this.save.car;
    if (unlock) this.car.setModel(car);
    this.save = {
      ...this.save,
      car,
      stars: this.save.stars + stars,
      tracksDone: this.save.tracksDone + 1,
      unlocked: unlock ? [...this.save.unlocked, unlock] : this.save.unlocked,
    };
    saveStuntSave(this.o.profileId, this.save);
    this.hud.setStars(this.save.stars);
    this.car.celebrate();
    this.o.audio.sting('success');
    this.mode = 'done';
    this.scene.time.delayedCall(STUNT_PLAY.finishHold * 1000, () => this.showFinishCard(stars, unlock));
  }

  private showFinishCard(stars: number, unlock: string | null): void {
    if (this.mode !== 'done') return;
    const { w, h } = this.o.rect;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.overlay.push(g); return g; };
    const cx = this.hudX + w / 2, cy = this.hudY + h / 2;
    add(this.scene.add.rectangle(cx, cy, Math.min(w - 80, 900), 560, 0x14213d, 0.94).setStrokeStyle(8, 0xffd43b));
    add(makeText(this.scene, cx, cy - 190, 'Stunt track done!', { size: 72, color: 0xffd43b, stroke: 8 }));
    add(makeText(this.scene, cx, cy - 80, `${'★'.repeat(Math.min(stars, 8))}  +${stars}`, { size: 72, color: 0xffd43b, stroke: 6 }));
    if (unlock) add(makeText(this.scene, cx, cy + 20, `New for your car: ${prettyVariant(unlock)}`, { size: 44, color: 0xffffff, stroke: 6, wrap: Math.min(w - 140, 840) }));
    add(new Button(this.scene, { x: cx - 190, y: cy + 170, w: 340, h: 130, label: 'Next track', fontSize: 52, color: 0x5bd16a,
      badge: this.o.device.kind === 'pad' ? 'A' : null, onClick: () => this.nextTrack() }));
    add(new Button(this.scene, { x: cx + 190, y: cy + 170, w: 340, h: 130, label: 'Tracks', fontSize: 52, onClick: () => this.openPick() }));
  }

  private wait(sec: number): Promise<void> {
    return new Promise((resolve) => this.scene.time.delayedCall(sec * 1000, resolve));
  }

  private alive(): boolean { return !!this.scene.sys && this.scene.sys.isActive(); }

  destroy(): void {
    this.stopEngine?.();
    this.clearOverlay();
    this.dropAllPanels();
    this.car.destroy();
    this.hud.destroy();
    this.scene.cameras.remove(this.worldCam);
    this.scene.cameras.remove(this.hudCam);
  }
}

/** "paint.rainbow" -> "Rainbow paint". */
function prettyVariant(id: string): string {
  const [aspect, name] = id.split('.');
  const words = (name ?? id).replace(/([A-Z])/g, ' $1').toLowerCase();
  const nice = words.charAt(0).toUpperCase() + words.slice(1);
  return aspect === 'paint' ? `${nice} paint` : aspect === 'wheels' ? `${nice} wheels` : nice;
}
