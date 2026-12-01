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
import { buildFinishBanner } from '../art/panel/finishBanner';
import { wallLayout } from '../art/panel/walls';
import { createStuntCar } from '../art/car';
import { STUNT, STUNT_ART, STUNT_DEBUG, STUNT_GEOM, STUNT_HUD, STUNT_LEVELS, STUNT_MUSIC, STUNT_PLAY, STUNT_SILLY, stuntMusicFor, type StuntMusicName } from '../config';
import { getStuntMusic } from '../audio/music';
import type { FeatureView, StuntCar, PanelView } from '../core/runtime';
import { type CarState, type EntryAction, type FreestyleSetup, type LevelId, type Op, type PanelGeometry, type PathSample, type RunPlan, type StuntPlayerSave, type Track, type ViewFrame } from '../core/types';
import { startGateOf } from '../logic/geometry';
import { AIM_PAN_SETTLED, aimNeedsPan, aimPan, carHalfLen, carModel, finishTrack, frameAim, frameFollow, generateTrack, loadStuntSave, panelGeometry, PROBLEM_KINDS, saveStuntSave, simulate, starsForTrack, rewardRows } from '../logic';
import { GarageView, label as partLabel } from '../garage';
import { actionBadge } from '../hud/badges';
import { setButtonBadge } from '../hud/badgeAttach';
import { AnswerHud, type ResultFrom, type ResultPoint } from '../hud/AnswerHud';
import { ColumnCalc } from '../hud/ColumnCalc';
import { DebugOverlay } from '../hud/DebugOverlay';
import { debugEnabled, subscribeDebug, toggleDebug } from '../hud/debugInfo';
import { adjust, answerFor, currentPanel, equationParts, launch, liveOpening, liveRampDelta, rampLabel, replayFlow, runDone, setAnswer, startFlow, type FlowState, type LaunchFrom } from './flow';
import { HeldInput, RepeatTimer, type HoldDir } from './hold';
import { SettingsView } from './SettingsView';
import { SillyPlayback } from './silly';
import { SillyDriver } from '../logic/silly';

export interface PaneRect { x: number; y: number; w: number; h: number }
export interface PaneOptions { index: number; rect: PaneRect; device: DeviceId; profileId: string; name: string; level?: LevelId; seed?: number; audio: WorkshopAudio;
  /** The hub's Players button: back to the 1/2-player join screen. */
  onPlayers?: () => void }

type Mode = 'pick' | 'aim' | 'run' | 'busy' | 'done';

const LEVEL_SUB: Record<LevelId, string> = { starting: 'Numbers 1 to 10', mid: 'Numbers 1 to 20', advanced: 'Find the jump!', freestyle: '' };
/** Freestyle's hub sub-label comes from the player's Settings, e.g. "Up to 40, +". */
const freestyleSub = (f: FreestyleSetup): string => `Up to ${f.max}, ${f.op === 'add' ? '+' : f.op === 'sub' ? '−' : '+ and −'}`;
const LEVEL_COLOR: Record<LevelId, number> = { starting: 0xbdf2c4, mid: 0xfff1a8, advanced: 0xffd2a8, freestyle: 0xc8b6ff };

/** One focusable item on the hub at a grid cell. */
interface HubItem { button: Button; row: number; col: number; level?: LevelId; back?: boolean; run(): void }
const HUB_ROW1: readonly LevelId[] = ['starting', 'mid', 'freestyle'];
/** The Debug switch is hidden on the hub for now (code kept). */
const SHOW_DEBUG_BUTTON = false;

export class Pane {
  readonly device: DeviceId;
  readonly worldCam: Phaser.Cameras.Scene2D.Camera;
  readonly hudCam: Phaser.Cameras.Scene2D.Camera;
  private readonly hudX: number;
  private readonly hudY: number;
  private readonly groundY: number;
  /** Finish banner after the last panel's gate (built with that panel). */
  private banner?: Phaser.GameObjects.Image;
  private readonly hud: AnswerHud;
  private readonly debug: DebugOverlay;
  private readonly calc: ColumnCalc;
  private unsubscribeDebugButton?: () => void;
  private save: StuntPlayerSave;
  private mode: Mode = 'pick';
  private flow: FlowState | null = null;
  private track: Track | null = null;
  private seed: number;
  /** Geometry stays for cheap spacing/replay; expensive art is kept only around the active panel. */
  private geoms: PanelGeometry[] = [];
  private views: (PanelView | undefined)[] = [];
  private backdrops: ({ destroy(): void } | undefined)[] = [];
  /** Ramp delta each panel's geometry (and so its built art) was last made with. */
  private geomDelta: number[] = [];
  /** A panel whose art is being built a step per frame ahead of the car (stage 0 backdrop, 1 panel, 2 features). */
  private partial: { i: number; stage: number; backdrop?: { destroy(): void }; view?: PanelView } | null = null;
  /** Feature reactions (trampoline squash, splashes, hoop sparkles, landing dust) per panel view, by segment. */
  private readonly feats = new Map<PanelView, { segment: number; v: FeatureView }[]>();
  private lastFed = -1;
  /** The launched run: one leg per panel driven, with its time offset in the chain. */
  private legs: { index: number; plan: RunPlan; t0: number; passed: boolean; bonus: boolean }[] = [];
  private legI = 0;
  private car: StuntCar;
  private frame: ViewFrame = { zoom: 0.6, centerX: 0, centerY: 0 };
  private targetFrame: ViewFrame | null = null;
  /** Tall (Freestyle) aim views pan between the start and the opening: seconds on that pan clock, and whether this view pans. */
  private aimClock = 0;
  private aimPans = false;
  private runT = 0;
  private runEnd = 0;
  private lastLand = -1;
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private pickCursor = 0;
  private hubItems: HubItem[] = [];
  /** The garage, open over the hub. */
  private garage: GarageView | null = null;
  /** The Settings panel, open over the hub. */
  private settings: SettingsView | null = null;
  /** The launched run keeps the car further left (Run all / replay). */
  private runLead = false;
  /** The track-start demo run is going (a crash that is not a miss). */
  private demo = false;
  /** Hold to repeat on +1 / −1 (keys, pads, touch). */
  private readonly heldInput = new HeldInput();
  private readonly repeat = new RepeatTimer();
  private holdDir: HoldDir | null = null;
  /** Replaying the last finished track (no rewards, no aiming). */
  private replaying = false;
  /** The 'done' card on screen is the replay's (confirm = replay again). */
  private isReplayDone = false;
  private stopEngine: (() => void) | null = null;
  /** Super Silly Strong run in progress, and the card after it. */
  private silly: { play: SillyPlayback; passed: Set<number>; hold: number; clock: number; banner: ReturnType<typeof makeText>; off: { sample: PathSample; speed: number; t: number } | null } | null = null;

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
    this.debug = new DebugOverlay(scene, this.hudCam, this.hudX, this.hudY);
    this.save = loadStuntSave(o.profileId);
    // Each player gets their own track (a fixed seed still differs per pane).
    this.seed = ((o.seed ?? (Date.now() & 0x7fffffff)) + o.index * 7919) >>> 0;
    this.hud = new AnswerHud(scene, this.hudX, this.hudY, rect.w, rect.h, o.device, {
      onStep: (action) => this.step(action),
      onOperator: (op) => this.operator(op),
      onGo: () => this.go('panel'),
      onRunAll: () => this.go('all'),
      onMenu: () => this.openPick(),
    });
    this.calc = new ColumnCalc(scene, this.hudX, this.hudY, rect.w, rect.h, actionBadge(o.device, 'confirm'));
    this.hud.setStars(this.save.stars);
    this.car = createStuntCar(scene, { model: carModel(this.save), fitHeight: STUNT.carFitUnits * STUNT.unitPx });
    this.car.root.setVisible(false).setY(this.groundY); // start in this pane's world band so camera routing picks this pane
    if (o.level) this.startTrack(o.level);
    else this.openPick();
  }

  /** World camera viewport size, for framing. */
  private paneSize(): { w: number; h: number } { return { w: this.worldCam.width, h: this.worldCam.height }; }

  // ------------------------------------------------------------------ input

  /** Back on the level picker with no track running leaves the game. */
  wantsQuit(): boolean { return this.mode === 'pick' && !this.track && !this.garage && !this.settings; }

  action(a: DeviceAction): void {
    if (this.calc.active) { if (a === 'confirm') this.calc.advance(); else if (a === 'back' || a === 'menu') this.calc.skip(); return; }
    if (this.silly) { if (a === 'back' || a === 'menu') this.stopSilly(); return; }
    if (this.mode === 'pick') { this.pickAction(a); return; }
    if (this.mode === 'done') {
      if (a === 'confirm') { if (this.flow?.phase === 'finish' && this.save.lastTrack && this.isReplayDone) this.startReplay(); else this.nextTrack(); }
      else if (a === 'topFace') { if (this.flow?.phase === 'finish' && this.save.lastTrack && !this.isReplayDone) this.startReplay(); }
      else if (a === 'leftFace') { if (this.flow?.phase === 'finish' && this.save.lastTrack && !this.isReplayDone) this.startSilly(); }
      else if (a === 'back' || a === 'menu') this.openPick();
      return;
    }
    if (a === 'menu') { this.openPick(); return; }
    if (this.mode !== 'aim' || !this.flow) return;
    if (a === 'confirm') { this.go('panel'); return; }
    if (a === 'topFace') { this.go('all'); return; }
    if ((a === 'left' || a === 'right') && !this.flow.entry && currentPanel(this.flow).problem.ask === 'operator') { this.operator(a === 'left' ? '+' : '-'); return; }
    if (a === 'up' || a === 'down') { this.applyAdjust(a); this.holdDir = a; this.repeat.reset(); }
  }

  private applyAdjust(a: EntryAction): void {
    if (!this.flow) return;
    const next = adjust(this.flow, a);
    if (next === this.flow) return;
    this.flow = next;
    this.hud.flash(a);
    this.hud.clearMiss();
    this.o.audio.sfx('click', { rate: a === 'up' ? 1.15 : 1 });
    this.refreshAnswer();
  }

  /** +1 / −1 tapped: one step now; holding repeats (see `updateHold`). */
  private step(action: 'up' | 'down'): void {
    if (this.mode !== 'aim' || !this.flow?.entry) return;
    this.applyAdjust(action);
    this.holdDir = action;
    this.repeat.reset();
  }

  /** Keep stepping while +1 / −1 (or up/down on the keys/pad) stays held. */
  private updateHold(dt: number): void {
    const held = this.mode === 'aim' ? (this.heldInput.held(this.o.device) ?? this.hud.touchHeld()) : null;
    if (!held || held !== this.holdDir) { this.holdDir = null; this.repeat.reset(); return; }
    for (let n = this.repeat.tick(dt); n > 0; n--) this.applyAdjust(held);
  }

  private operator(op: Op): void {
    if (this.mode !== 'aim' || !this.flow) return;
    this.flow = setAnswer(this.flow, { kind: 'operator', op }, null);
    this.o.audio.sfx('click');
    this.hud.clearMiss();
    this.refreshAnswer();
  }

  // ------------------------------------------------------------------ level pick

  /** The hub: tracks, Garage, Replay and the device's debug switch. */
  private openPick(): void {
    if (this.mode === 'run' || this.mode === 'busy') return;
    this.clearOverlay();
    this.mode = 'pick';
    this.menuMusic();
    const { w, h } = this.o.rect;
    const wide = w >= 1400;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.overlay.push(g); return g; };
    add(this.scene.add.rectangle(this.hudX + w / 2, this.hudY + h / 2, w, h, 0x14213d, 0.92));
    add(makeText(this.scene, this.hudX + w / 2, this.hudY + (wide ? 110 : 110), `${this.o.name}, pick a track`, { size: wide ? 64 : 56, color: 0xffd43b, stroke: 8 }));
    const cx = this.hudX + w / 2;
    const items: HubItem[] = [];
    // Levels: row 1 = Starting, Mid, Freestyle; row 2 = Advanced Tricks.
    const bw = wide ? 420 : 295, bh = wide ? 200 : 150, gap = wide ? 28 : 10;
    const y1 = this.hudY + (wide ? 330 : 480), y2 = this.hudY + (wide ? 560 : 640);
    const advH = wide ? 170 : 120, advW = wide ? 420 : 560;
    HUB_ROW1.forEach((id, i) => {
      const x = cx + (i - 1) * (bw + gap);
      const spec = STUNT_LEVELS[id];
      const sub = !wide ? undefined : id === 'freestyle' ? freestyleSub(this.freestyleSetup()) : LEVEL_SUB[id];
      const label = wide ? spec.label : spec.label.replace(' ', '\n');
      const button = add(new Button(this.scene, { x, y: y1, w: bw, h: bh, label, sub, fontSize: wide ? 54 : 40,
        color: LEVEL_COLOR[id], onClick: () => this.pickLevel(id) }));
      items.push({ button, row: 0, col: i, level: id, run: () => this.pickLevel(id) });
    });
    const adv = add(new Button(this.scene, { x: cx, y: y2, w: advW, h: advH, label: STUNT_LEVELS.advanced.label, sub: LEVEL_SUB.advanced, fontSize: wide ? 54 : 48,
      color: LEVEL_COLOR.advanced, onClick: () => this.pickLevel('advanced') }));
    items.push({ button: adv, row: 1, col: 1, level: 'advanced', run: () => this.pickLevel('advanced') });
    // Garage and Replay under the levels.
    const row = 2;
    const y3 = this.hudY + (wide ? 830 : 800);
    const gh = wide ? 150 : 110;
    const sw = wide ? 420 : 370;
    const garage = add(new Button(this.scene, { x: cx - (sw / 2 + 18), y: y3, w: sw, h: gh, label: 'Garage', fontSize: 56,
      color: 0x8fd3ff, onClick: () => this.openGarage() }));
    items.push({ button: garage, row, col: 0, run: () => this.openGarage() });
    const last = this.save.lastTrack;
    const replay = add(new Button(this.scene, { x: cx + (sw / 2 + 18), y: y3, w: sw, h: gh, label: 'Replay', fontSize: 56,
      sub: last ? STUNT_LEVELS[last.level].label : 'Finish a track first', color: 0xe6c8ff, onClick: () => this.startReplay() }));
    replay.setEnabled(!!last);
    items.push({ button: replay, row, col: 1, run: () => this.startReplay() });
    this.addRewardTracker(add, wide, cx, w, h);
    const { w: dw, h: dh, inset, font } = STUNT_DEBUG.button;
    if (SHOW_DEBUG_BUTTON) {
      const debugLabel = (): string => `Debug ${debugEnabled() ? 'On' : 'Off'}`;
      const runDebug = (): void => { this.o.audio.sfx('click'); toggleDebug(); };
      const debug = add(new Button(this.scene, { x: this.hudX + inset + dw / 2, y: this.hudY + h - inset - dh / 2,
        w: dw, h: dh, label: debugLabel(), fontSize: font, onClick: runDebug }));
      items.push({ button: debug, row: row + 1, col: 0, run: runDebug });
      this.unsubscribeDebugButton = subscribeDebug(() => debug.setLabel(debugLabel()));
    }
    const runSettings = (): void => this.openSettings();
    const settingsBtn = add(new Button(this.scene, { x: this.hudX + w - inset - dw / 2, y: this.hudY + h - inset - dh / 2,
      w: dw, h: dh, label: 'Settings', fontSize: font, onClick: runSettings }));
    items.push({ button: settingsBtn, row: row + 1, col: 2, run: runSettings });
    // Top-left Back: the 1/2-player join screen (B / back does the same).
    const runBack = (): void => this.o.onPlayers?.();
    const backBtn = add(new Button(this.scene, { x: this.hudX + 24 + (wide ? 130 : 85), y: this.hudY + 24 + (wide ? 60 : 40), w: wide ? 260 : 170, h: wide ? 120 : 80,
      label: 'Back', fontSize: wide ? 48 : 40, color: 0xffffff, badge: actionBadge(this.o.device, 'back'), onClick: runBack }));
    items.push({ button: backBtn, row: -1, col: 0, back: true, run: runBack });
    this.hubItems = items;
    this.pickCursor = Math.max(0, items.findIndex((it) => it.level === this.save.level));
    this.focusPick();
  }

  /** Hub reward tracker: 10 yellow stars -> new part (row 1), 5 red stars (parts won) -> new car (row 2), no total. */
  private addRewardTracker(add: <T extends Phaser.GameObjects.GameObject>(g: T) => T, wide: boolean, cx: number, w: number, h: number): void {
    const stars = this.save.stars;
    const r = rewardRows(stars);
    const bw = wide ? 640 : 880, bh = wide ? 170 : 130;
    // Mobile (narrow) layout: the box sits between the level rows and the Garage/Replay buttons, clear of both.
    const bx = wide ? this.hudX + w - 30 - bw / 2 : cx, by = wide ? this.hudY + Math.min(h * 0.7, 650) : this.hudY + 270;
    add(this.scene.add.rectangle(bx, by, bw, bh, 0x1d3160, 0.95).setStrokeStyle(6, 0xffd43b));
    const t = (x: number, y: number, str: string, size: number, color: number, originX = 0.5): void => {
      const o = makeText(this.scene, x, y, str, { size, color, stroke: 6 });
      o.setOrigin(originX, 0.5);
      add(o);
    };
    const sp = wide ? 34 : 54, sz = wide ? 34 : 48, labelGap = 14;
    const row = (y: number, slots: number, filled: number, on: number, label: string, lc: number): void => {
      const probe = makeText(this.scene, 0, 0, label, { size: 40, stroke: 6 });
      const labelW = probe.width;
      probe.destroy();
      const left = bx - (slots * sp + labelGap + labelW) / 2;
      for (let i = 0; i < slots; i++) t(left + sp / 2 + i * sp, y, i < filled ? '★' : '☆', sz, i < filled ? on : 0x8fa3c8);
      t(left + slots * sp + labelGap, y, label, 40, lc, 0);
    };
    row(by - 32, r.yellowSlots, r.yellow, 0xffd43b, 'New part!', 0xffffff);
    row(by + 32, r.redSlots, r.red, 0xff5a5a, 'New car!', 0x9fe8ff);
  }

  private focusPick(): void {
    const badge = actionBadge(this.o.device, 'confirm');
    this.hubItems.forEach((it, i) => { it.button.setFocused(i === this.pickCursor); setButtonBadge(this.scene, it.button, it.back ? actionBadge(this.o.device, 'back') : i === this.pickCursor ? badge : null); });
  }

  private pickAction(a: DeviceAction): void {
    if (this.garage) { if (a !== 'menu' && a !== 'topFace' && a !== 'leftFace') this.garage.action(a); return; }
    if (this.settings) { if (a !== 'topFace' && a !== 'leftFace') this.settings.action(a); return; }
    const cur = this.hubItems[this.pickCursor];
    if (!cur) return;
    const enabled = (it: HubItem): boolean => !!it.button.rect().enabled;
    const find = (row: number, col: number): number => {
      const inRow = this.hubItems.map((it, i) => ({ it, i })).filter(({ it }) => it.row === row && enabled(it));
      if (!inRow.length) return -1;
      inRow.sort((p, q) => Math.abs(p.it.col - col) - Math.abs(q.it.col - col));
      return inRow[0].i;
    };
    let next = -1;
    if (a === 'left' || a === 'right') next = find(cur.row, cur.col + (a === 'left' ? -1 : 1));
    else if (a === 'up' || a === 'down') next = find(cur.row + (a === 'up' ? -1 : 1), cur.col);
    else if (a === 'confirm') { cur.run(); return; }
    else if (a === 'back' && this.track) { this.clearOverlay(); this.mode = this.flow?.phase === 'finish' ? 'done' : 'aim'; return; }
    if (next >= 0 && next !== this.pickCursor) {
      this.pickCursor = next;
      this.focusPick();
      this.o.audio.sfx('select');
    }
  }

  /** Garage: choose the vehicle and equip unlocked parts; the car on the track follows every change. */
  private openGarage(): void {
    this.o.audio.sfx('click');
    this.garage?.destroy();
    const { w, h } = this.o.rect;
    this.garage = new GarageView(this.scene, { x: this.hudX, y: this.hudY, w, h }, this.save, {
      onChange: (save) => { this.save = save; saveStuntSave(this.o.profileId, save); this.car.setModel(carModel(save)); },
      onClose: () => { this.garage?.destroy(); this.garage = null; this.openPick(); },
      device: this.o.device,
      sfx: (name) => this.o.audio.sfx(name),
    });
  }

  /** Settings: saved per profile as they change. */
  private openSettings(): void {
    this.o.audio.sfx('click');
    this.settings?.destroy();
    const { w, h } = this.o.rect;
    this.settings = new SettingsView(this.scene, { x: this.hudX, y: this.hudY, w, h }, this.save, {
      onChange: (save) => { this.save = save; saveStuntSave(this.o.profileId, save); },
      onClose: () => { this.settings?.destroy(); this.settings = null; this.openPick(); },
      device: this.o.device,
      sfx: (name) => this.o.audio.sfx(name),
    });
  }

  private pickLevel(level: LevelId): void {
    this.o.audio.sfx('click');
    this.save = { ...this.save, level };
    saveStuntSave(this.o.profileId, this.save);
    this.startTrack(level);
  }

  private clearOverlay(): void {
    this.unsubscribeDebugButton?.();
    this.unsubscribeDebugButton = undefined;
    this.garage?.destroy();
    this.garage = null;
    this.settings?.destroy();
    this.settings = null;
    for (const g of this.overlay) g.destroy();
    this.overlay = [];
    this.hubItems = [];
  }

  // ------------------------------------------------------------------ track and panels

  /** Use the trick count for this pane's layout. */
  private tricksFor(level: LevelId): number {
    const spec = STUNT_LEVELS[level];
    return this.o.rect.w < STUNT_HUD.compactBelow ? spec.tricksNarrow : spec.tricks;
  }

  /** The Freestyle range and operators from this player's Settings. */
  private freestyleSetup(): FreestyleSetup {
    const { freestyleMax, op } = this.save.settings;
    return { max: freestyleMax, op };
  }

  private startTrack(level: LevelId): void {
    this.clearOverlay();
    this.replaying = false;
    this.seed = (this.seed + 1) >>> 0;
    this.track = generateTrack(this.seed, level, { tricks: this.tricksFor(level), independent: this.save.settings.op !== 'both', op: this.save.settings.op,
      ...(level === 'freestyle' ? { freestyle: this.freestyleSetup() } : {}) });
    this.flow = startFlow(this.track);
    this.dropAllPanels();
    this.showCurrent(true);
    this.trackMusic();
    this.scheduleDemo();
  }

  /**
   * Track start: once the aim view has settled, the first panel runs by itself with no answer set so the crash shows
   * the problem. Not a miss. Skipped when the player already touched the answer (or the unset answer would pass).
   */
  private scheduleDemo(): void {
    const flow = this.flow;
    if (!flow || this.replaying) return;
    const p = currentPanel(flow).problem;
    if (PROBLEM_KINDS[p.ask].evaluate(p, flow.answer).pass) return;
    this.scene.time.delayedCall(STUNT_PLAY.demoDelaySec * 1000, () => {
      if (!this.alive() || this.flow !== flow || this.mode !== 'aim' || this.replaying) return;
      this.demo = true;
      this.go('panel');
    });
  }

  private nextTrack(): void {
    if (!this.track) return;
    this.startTrack(this.track.level);
  }

  /** Replay the last finished track: the equation list first, then one run over every panel. */
  private startReplay(): void {
    const last = this.save.lastTrack;
    if (!last) return;
    const independent = last.independent;
    const track = generateTrack(last.seed, last.level, { tricks: this.tricksFor(last.level), independent, ...(last.op ? { op: last.op } : {}), ...(last.freestyle ? { freestyle: last.freestyle } : {}) });
    // Older multi-trick saves use the current course layout for the seed, which may have different equations.
    const answers = last.tricks === track.tricks ? last.answers
      : track.panels.map(({ problem }) => PROBLEM_KINDS[problem.ask].correct(problem));
    const flow = replayFlow(track, answers);
    if (!flow) return;
    this.o.audio.sfx('click');
    this.clearOverlay();
    this.track = track;
    this.flow = flow;
    this.replaying = true;
    this.dropAllPanels();
    this.ensureGeometry(track.panels.length - 1);
    this.keepPanels(0);
    const start = this.startOf(0);
    this.car.root.setVisible(true);
    this.car.park(start.x, start.y);
    this.mode = 'busy';
    this.hud.setEnabled(false);
    this.hud.setRunAll(false);
    this.hud.hideEquation();
    this.targetFrame = frameAim(this.geoms[0], this.heightsFor(0), this.paneSize());
    this.frame = { ...this.targetFrame };
    this.trackMusic();
    const lines = track.panels.map((p, i) => {
      const parts = equationParts(p);
      const a = answers[i];
      const v = a.kind === 'number' ? String(a.value) : '';
      const op = parts.unknown === 'op' && a.kind === 'operator' ? (a.op === '+' ? '+' : '−') : parts.op;
      return `${parts.start} ${op} ${parts.unknown === 'operand' ? v : parts.operand} = ${parts.unknown === 'result' ? v : parts.result}`;
    });
    const sec = STUNT_HUD.replay.introSec;
    this.hud.replayList(lines, sec);
    this.scene.time.delayedCall(sec * 1000 + 300, () => {
      if (!this.alive() || !this.replaying || this.flow !== flow) return;
      this.mode = 'aim';
      this.go('all');
    });
  }

  private placement(originX: number): { originX: number; groundY: number; maxHeight: number; minHeight: number } {
    return { originX, groundY: this.groundY, maxHeight: this.track!.maxHeight, minHeight: this.track!.minHeight };
  }

  /** Ramp delta panel i is drawn/driven with (solved, live current, or the unset next one). */
  private deltaFor(i: number): number {
    const p = this.track!.panels[i].problem;
    return PROBLEM_KINDS[p.ask].evaluate(p, answerFor(this.flow!, i)).rampDelta;
  }

  /** Restore one panel's art all at once (needed right now: replay, Run all, retry, aiming). */
  private buildPanelArt(i: number): void {
    while (!this.buildStep(i)) { /* finish every stage */ }
  }

  /** One stage of building panel i's art; true once the panel is complete and resident. */
  private buildStep(i: number): boolean {
    if (this.partial && this.partial.i !== i) this.discardPartial();
    const part = this.partial ?? (this.partial = { i, stage: 0 });
    const { panels, maxHeight, minHeight } = this.track!;
    const panel = panels[i], geom = this.geoms[i], flow = this.flow!;
    if (part.stage === 0) {
      part.backdrop = buildBackdrop(this.scene, panel.theme, geom, panel.seed);
      part.stage = 1;
      return false;
    }
    if (part.stage === 1) {
      part.view = buildPanel(this.scene, panel, geom, maxHeight, minHeight);
      part.stage = 2;
      return false;
    }
    const view = part.view!;
    this.partial = null;
    this.backdrops[i] = part.backdrop;
    this.views[i] = view;
    if (i === panels.length - 1) this.banner = buildFinishBanner(this.scene, this.bannerX(geom), geom.groundY - geom.segments[geom.segments.length - 1].h1 * geom.unitPx);
    view.setActive?.(false);
    this.buildFeatures(view, panel, geom);
    const p = panel.problem, ans = answerFor(flow, i);
    view.setOpening(PROBLEM_KINDS[p.ask].evaluate(p, ans).opening);
    view.setRampLabel(PROBLEM_KINDS[p.ask].rampLabel(p, ans));
    if (!this.replaying && i <= flow.index && flow.phase === 'run') {
      // Restore the shared gate label handoff for panels already visited on this track.
      view.setFocus('opening');
      view.setFocus('none');
    }
    if (i < flow.index || this.replaying) view.update(STUNT_ART.openingSlideSec);
    return true;
  }

  private discardPartial(): void {
    const p = this.partial;
    this.partial = null;
    p?.view?.destroy();
    p?.backdrop?.destroy();
  }

  /** Feature art (props, hoops, water) for a panel view, built from its current geometry. */
  private buildFeatures(view: PanelView, panel: Track['panels'][number], geom: PanelGeometry): void {
    this.feats.set(view, geom.segments.flatMap((seg, segment) => seg.kind === 'feature' && seg.feature
      ? [{ segment, v: FEATURE_ART[seg.feature](this.scene, seg, geom, panel.seed + segment, panel.theme) }] : []));
  }

  private bannerX(g: PanelGeometry): number { return g.exitWallX + g.wallThick + STUNT_ART.finish.past; }

  /** Geometry is small and remains available for chained simulation and replay. */
  private ensureGeometry(upto: number): void {
    const n = this.track!.panels.length;
    for (let i = 0; i <= Math.min(upto, n - 1); i++) {
      if (this.geoms[i]) continue;
      const originX = i === 0 ? 0 : this.geoms[i - 1].nextOriginX;
      const delta = this.deltaFor(i);
      this.geoms[i] = panelGeometry(this.track!.panels[i], delta, this.placement(originX));
      this.geomDelta[i] = delta;
    }
  }

  private dropAllPanels(): void {
    this.discardPartial();
    for (let i = 0; i < this.views.length; i++) this.dropPanelArt(i);
    this.geoms = []; this.views = []; this.backdrops = []; this.geomDelta = [];
  }

  private dropPanelArt(i: number): void {
    this.dropView(this.views[i]);
    delete this.views[i];
    this.backdrops[i]?.destroy();
    delete this.backdrops[i];
    if (i === this.track!.panels.length - 1) { this.banner?.destroy(); this.banner = undefined; }
  }

  /** Keep the active panel and its immediate neighbors resident, plus any earlier panel still on screen. */
  private keepPanels(center: number): void {
    const first = Math.max(0, center - 1);
    const last = Math.min(center + 1, this.track!.panels.length - 1);
    // Panels prefetched ahead (up to center + STUNT_PLAY.prefetchAhead) stay resident.
    for (let i = 0; i < this.views.length; i++) {
      if (this.views[i] && (i < first || i > center + STUNT_PLAY.prefetchAhead) && !this.onScreen(i)) this.dropPanelArt(i);
    }
    this.ensureGeometry(last);
    for (let i = first; i <= last; i++) if (!this.views[i]) this.buildPanelArt(i);
  }

  /** Does panel i's x-range touch what the camera shows (now or when it settles)? */
  private onScreen(i: number): boolean {
    const g = this.geoms[i];
    if (!g) return false;
    const m = STUNT_PLAY.keepMargin;
    for (const f of [this.frame, this.targetFrame]) {
      if (!f) continue;
      const half = this.o.rect.w / (2 * f.zoom);
      if (g.exitWallX + g.wallThick > f.centerX - half - m && g.entryWallX < f.centerX + half + m) return true;
    }
    return false;
  }

  /** While aiming (car standing still), at most one step per frame: build up to STUNT_PLAY.prefetchAhead panels ahead
   *  (backdrop / panel / features). During a run nothing is built here (the gate's ensureWindow covers a miss);
   *  instead one passed panel is freed per frame once it is fully off screen. */
  private pumpPanels(): void {
    if (!this.track || !this.flow) return;
    const aiming = this.mode === 'aim';
    const k = aiming ? this.flow.index : this.legs[Math.max(0, this.legI)]?.index ?? this.flow.index;
    const n = this.track.panels.length;
    if (aiming) {
      const ahead = Array.from({ length: STUNT_PLAY.prefetchAhead }, (_, j) => k + 1 + j);
      const want = this.partial ? this.partial.i : ahead.find((i) => i < n && !this.views[i]);
      if (want !== undefined && want < n) { this.ensureGeometry(want); this.buildStep(want); }
      return;
    }
    for (let i = 0; i < this.views.length; i++) {
      if (this.views[i] && (i < k - 1 || i > k + STUNT_PLAY.prefetchAhead) && !this.onScreen(i)) { this.dropPanelArt(i); return; }
    }
  }

  /** At a gate: make sure the panels around the car exist (normally the look-ahead already built them). No drops here. */
  private ensureWindow(center: number): void {
    const first = Math.max(0, center - 1);
    const last = Math.min(center + 1, this.track!.panels.length - 1);
    this.ensureGeometry(last);
    for (let i = first; i <= last; i++) if (!this.views[i]) this.buildPanelArt(i);
  }

  /** The car waiting on panel i's entry flat, rolling off at the slowest speed (GO on a panel after the first). */
  private restState(i: number): CarState {
    const p = this.startOf(i);
    return { x: p.x, y: p.y, vx: STUNT_GEOM.minSpeed, vy: 0, angle: 0, airborne: false, speed: STUNT_GEOM.minSpeed };
  }

  /** First sample position of panel i (where the car waits / rebuilds). */
  private startOf(i: number): { x: number; y: number } {
    const g = this.geoms[i];
    const seg = g.segments[0];
    // Independent panels start right after their start-number gate, not before the entry ramp.
    const sg = startGateOf(g);
    if (sg) return { x: sg.x1 + carHalfLen(g) * 0.5, y: g.groundY - sg.h * g.unitPx };
    return { x: seg.x0 + Math.min(carHalfLen(g), seg.x1 - seg.x0), y: g.groundY - seg.h0 * g.unitPx };
  }

  /** Aim at the current panel (the next one is already built ahead of it). */
  private showCurrent(snap: boolean): void {
    const flow = this.flow!;
    const k = flow.index;
    this.keepPanels(k);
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
    this.syncActive(k);
    const live = liveRampDelta(flow);
    // Live ramps move the terrain; skip the rebuild when the delta is the one this panel was built with.
    if (panel.problem.ask !== 'result' && live !== this.geomDelta[k]) {
      this.geoms[k] = panelGeometry(panel, live, this.placement(this.geom.originX));
      this.geomDelta[k] = live;
      view.setGeometry(this.geoms[k]);
      // Live ramps move the terrain: feature objects are rebuilt on the new geometry so they follow it.
      for (const f of this.feats.get(view) ?? []) f.v.destroy();
      this.buildFeatures(view, panel, this.geoms[k]);
    }
    view.setOpening(liveOpening(flow));
    view.setRampLabel(rampLabel(flow));
    view.setFocus(panel.problem.ask === 'result' ? 'opening' : 'ramp');
    this.hud.setAnswer(flow.answer, flow.entry);
    this.aimPans = aimNeedsPan(this.geom, this.aimHeights(), this.paneSize());
    this.aimClock = snap ? 0 : AIM_PAN_SETTLED;
    this.targetFrame = frameAim(this.geom, this.aimHeights(), this.paneSize(), aimPan(this.aimClock));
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
    this.ensureGeometry(this.flow.legs[this.flow.legs.length - 1].index);
    // Plan the legs: the first starts where the car waits; each next one starts from the exact state the previous
    // one handed over at the shared gate (in the air), so the car never moves backward between panels.
    this.legs = [];
    let t0 = 0;
    let state: CarState | undefined = this.flow.legs[0].index > 0 ? this.restState(this.flow.legs[0].index) : undefined;
    const lastPanel = this.flow.track.panels.length - 1;
    for (const leg of this.flow.legs) {
      const g = this.geoms[leg.index];
      const plan = simulate(g, leg.outcome, { startState: state, final: leg.index === lastPanel });
      this.legs.push({ index: leg.index, plan, t0, passed: false, bonus: leg.bonus });
      t0 += plan.duration;
      state = plan.exit;
      if (!leg.outcome.pass || !state) break;
    }
    this.runEnd = t0;
    this.runT = 0;
    this.runLead = from === 'all' || this.replaying;
    this.legI = -1;
    this.lastLand = -1;
    this.mode = 'run';
    this.targetFrame = null;
    this.hud.setEnabled(false);
    this.hud.hideEquation();
    this.hud.flash('go');
    this.view?.setFocus('none');
    const first = this.legs[0].plan.samples[0];
    if (from === 'all') {
      // Run all starts back at the beginning of the track.
      if (!this.views[0] && this.views[1]) this.dropPanelArt(1);
      this.keepPanels(0);
      this.car.park(first.x, first.y);
      this.frame = { ...this.frame, centerX: first.x + (this.o.rect.w / this.frame.zoom) * 0.3 };
    }
    this.o.audio.sfx('engineRev');
    this.stopEngine = this.o.audio.loop('engine', { volume: 0.5 });
  }

  /** Only the panel being played shows its numbers and arrow; every other panel's numbers fade out. */
  private syncActive(k: number): void {
    this.views.forEach((v, i) => v?.setActive?.(i === k));
  }

  /** Destroy a panel view and its feature views. */
  private dropView(view: PanelView | undefined): void {
    if (!view) return;
    for (const f of this.feats.get(view) ?? []) f.v.destroy();
    this.feats.delete(view);
    view.destroy();
  }

  update(dt: number): void {
    this.debug.update(this.views.filter(Boolean).length);
    for (const v of this.views) v?.update(dt);
    for (const list of this.feats.values()) for (const f of list) f.v.update(dt);
    this.updateHold(dt);
    if (this.silly) this.stepSilly(dt);
    else if (this.mode === 'run' && this.legs.length) { this.stepRun(dt); this.pumpPanels(); }
    else if (this.targetFrame) {
      if (this.mode === 'aim') this.pumpPanels();
      if (this.mode === 'aim' && this.aimPans && this.geom) {
        this.aimClock += dt;
        this.targetFrame = frameAim(this.geom, this.aimHeights(), this.paneSize(), aimPan(this.aimClock));
      }
      const a = 1 - Math.exp(-dt / (STUNT_PLAY.frameSec / 3));
      this.frame = {
        zoom: this.frame.zoom + (this.targetFrame.zoom - this.frame.zoom) * a,
        centerX: this.frame.centerX + (this.targetFrame.centerX - this.frame.centerX) * a,
        centerY: this.frame.centerY + (this.targetFrame.centerY - this.frame.centerY) * a,
      };
    }
    this.worldCam.setZoom(this.frame.zoom).centerOn(this.frame.centerX, this.frame.centerY);
    for (const v of this.views) v?.setZoom(this.frame.zoom);
    const viewTop = this.frame.centerY - this.o.rect.h / (2 * this.frame.zoom);
    for (const v of this.views) v?.setViewTop?.(viewTop);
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
    const leg = this.legs[li];
    if (li !== this.legI) {
      this.legI = li; this.lastFed = -1; this.lastLand = -1;
      this.ensureWindow(leg.index);
      this.syncActive(leg.index);
      // The first panel of a replay / Run all shows its own equation at once; later ones swap in after the result.
      const own = li === 0 && (this.replaying || leg.index !== this.flow!.index);
      this.swapDone = own;
      if (own) this.showReplayEquation(leg.index);
    }
    this.maybeSwapEquation(leg);
    const plan = leg.plan;
    const geom = this.geoms[leg.index];
    const view = this.views[leg.index]!;
    const lt = this.runT - leg.t0;
    // Samples are not evenly spaced in time (take-offs and touchdowns add one): find the last one at or before lt.
    let lo = 0, hi = plan.samples.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (plan.samples[m].t <= lt) lo = m; else hi = m - 1; }
    const i = lo;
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
    // After the last gate the camera lets the car roll through the finish banner and off screen.
    const rollingOut = plan.outcome.pass && leg.index === this.track!.panels.length - 1 && s.x > this.bannerX(geom);
    if (!rollingOut) this.frame = frameFollow(s, geom, this.heightsFor(leg.index), this.paneSize(), this.frame, dt, this.runLead);
    if (plan.outcome.pass && !leg.passed && s.x >= geom.exitWallX + geom.wallThick / 2) {
      leg.passed = true;
      view.passWall();
      this.o.audio.sfx('whoosh');
      // The panel being solved: big success; the panels replayed in Run all just sparkle.
      if (this.replaying || leg.index < this.flow!.index) { this.hud.result(true, this.resultFrom(view)); this.o.audio.sfx('cheer', { volume: 0.4 }); }
      else if (leg.index === this.flow!.index) { this.hud.result(true, this.resultFrom(view)); this.o.audio.sfx('cheer', { volume: 0.6 }); }
    }
    if (this.runT >= this.runEnd) void this.endRun();
  }

  /** The on-course values in pane-local screen px, for the result animation. */
  private resultFrom(view: PanelView): ResultFrom | undefined {
    const a = view.labelAnchors?.();
    if (!a) return undefined;
    const z = this.frame.zoom, left = this.frame.centerX - this.o.rect.w / (2 * z), top = this.frame.centerY - this.o.rect.h / (2 * z);
    const conv = (p?: { x: number; y: number; px: number }): ResultPoint | undefined => (p ? { x: (p.x - left) * z, y: (p.y - top) * z, px: p.px * z } : undefined);
    return { start: conv(a.start), end: conv(a.end), op: conv(a.op) };
  }

  /** A chained run that reached the next panel: once the car is a third of the way in, the bottom equation is that panel's. */
  private maybeSwapEquation(leg: { index: number; passed: boolean; bonus: boolean }): void {
    if (this.swapDone || !this.flow || !(leg.bonus || this.legI > 0) || this.hud.resultBusy()) return;
    const g = this.geoms[leg.index], x = this.car.root.x;
    if (!g) return;
    const frac = (x - g.entryWallX) / Math.max(1, g.exitWallX - g.entryWallX);
    if (frac < STUNT_PLAY.nextEquationFrac) return;
    this.swapDone = true;
    const panel = this.track!.panels[leg.index];
    this.hud.setPanel(panel, leg.index, this.track!.panels.length);
    this.hud.setAnswer(answerFor(this.flow, leg.index), null);
    this.hud.intro();
  }
  private swapDone = false;

  private async endRun(): Promise<void> {
    this.mode = 'busy';
    this.stopEngine?.(); this.stopEngine = null;
    const last = this.legs[this.legs.length - 1];
    const geom = this.geoms[last.index];
    const view = this.views[last.index]!;
    const plan = last.plan;
    const solving = this.flow!.index;
    if (!plan.outcome.pass) {
      const hit = plan.impact ?? { x: geom.exitWallX, y: plan.samples[plan.samples.length - 1].y, vx: 500, vy: 0, t: 0 };
      view.hitWall(hit.x, hit.y);
      // The panel being solved shows its red result; the bonus crash into the next panel is just a crash.
      if (!last.bonus) this.hud.result(false, this.resultFrom(view));
      this.o.audio.sfx('crash');
      this.scene.time.delayedCall(180, () => this.o.audio.sfx('boing'));
      await this.car.scatter(hit.vx, hit.vy, this.debrisFloor(last.index, hit.y));
      this.flow = runDone(this.flow!);
      const wasDemo = this.demo;
      if (wasDemo) { this.demo = false; this.flow = { ...this.flow, misses: 0 }; } // the demo crash is not a miss
      const k = this.flow.index;
      const start = this.startOf(k);
      this.o.audio.sfx('pop');
      await this.car.reassemble(start.x, start.y);
      if (!this.alive()) return;
      // The demo run only shows the problem: no worked answer before the kid has tried.
      if (k === solving && !last.bonus && !wasDemo) await this.revealCalc(solving);
      if (!this.alive()) return;
      if (k !== solving) { this.showCurrent(false); return; } // solved: on to the next panel (it just crashed there)
      this.mode = 'aim';
      this.hud.setEnabled(true);
      this.refreshAnswer();
      return;
    }
    // The last leg passed: only the final panel ends a run on a pass.
    this.flow = runDone(this.flow!);
    await this.wait(STUNT_PLAY.passHold);
    if (!this.alive()) return;
    if (!this.replaying) await this.revealCalc(last.index);
    if (!this.alive()) return;
    if (this.flow.phase === 'finish') { this.isReplayDone = false; if (this.replaying) this.replayDone(); else this.finish(); return; }
    this.showCurrent(false);
  }

  /** Freestyle with "Show calculation" on: after the result feedback, the place-value column working of the panel's equation. */
  private async revealCalc(i: number): Promise<void> {
    const t = this.track;
    if (!t || !(t.level === 'freestyle' && this.save.settings.showCalc)) return;
    while (this.hud.resultBusy() && this.alive()) await this.wait(0.1);
    if (!this.alive()) return;
    await this.calc.play(t.panels[i].problem.eq);
  }


  /** Replay: the equation of the panel the car is driving, solved, as the faint title (✓ when it passes the gate). */
  private showReplayEquation(i: number): void {
    const panel = this.track!.panels[i];
    this.hud.setPanel(panel, i, this.track!.panels.length);
    this.hud.setAnswer(answerFor(this.flow!, i), null);
    this.hud.intro();
  }

  /** Replay finished: the same end card as a first completion, no rewards. */
  private replayDone(): void {
    this.replaying = false;
    this.car.celebrate();
    this.o.audio.sting('success');
    this.mode = 'done';
    this.scene.time.delayedCall(STUNT_PLAY.finishHold * 1000, () => this.showFinishCard(null, null, null));
  }

  private debrisFloor(i: number, impactY: number): number {
    const g = this.geoms[i];
    return Math.max(impactY, g.groundY + STUNT_ART.gateChasmDepth);
  }

  private finish(): void {
    const flow = this.flow!;
    const stars = starsForTrack(flow.firstTry, flow.track.panels.length, flow.track.level);
    const t = flow.track;
    const r = finishTrack(this.save, { level: t.level, seed: t.seed, tricks: t.tricks, answers: [...flow.solved], stars: stars.total, independent: t.independent, op: t.op, freestyle: t.freestyle });
    this.save = r.save;
    saveStuntSave(this.o.profileId, this.save);
    this.hud.setStars(this.save.stars);
    this.car.celebrate();
    this.o.audio.sting('success');
    this.mode = 'done';
    this.scene.time.delayedCall(STUNT_PLAY.finishHold * 1000, () => this.showFinishCard(stars.total, r.unlockedPart, r.unlockedVehicle));
  }

  private showFinishCard(stars: number | null, unlock: string | null, vehicle: string | null): void {
    if (this.mode !== 'done') return;
    const { w, h } = this.o.rect;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.overlay.push(g); return g; };
    const cx = this.hudX + w / 2, cy = this.hudY + h / 2;
    add(this.scene.add.rectangle(cx, cy + 80, Math.min(w - 80, 900), 760, 0x14213d, 0.94).setStrokeStyle(8, 0xffd43b));
    add(makeText(this.scene, cx, cy - 190, 'Stunt track done!', { size: 72, color: 0xffd43b, stroke: 8 }));
    if (stars !== null) add(makeText(this.scene, cx, cy - 80, `${'★'.repeat(Math.min(stars, 8))}  +${stars}`, { size: 72, color: 0xffd43b, stroke: 6 }));
    const news = [
      vehicle ? `New car: ${partLabel(vehicle)}! Pick it in the Garage` : '',
      unlock ? `New part: ${partLabel(unlock)}${unlock.startsWith('paint.') ? ' paint' : unlock.startsWith('wheels.') ? ' wheels' : ''}! Try it in the Garage` : '',
    ].filter(Boolean).join('\n');
    if (news) add(makeText(this.scene, cx, cy + 20, news, { size: 44, color: 0xffffff, stroke: 6, wrap: Math.min(w - 140, 840) }));
    const bw = 260, gap = 275, by = cy + 170;
    add(new Button(this.scene, { x: cx - gap, y: by, w: bw, h: 130, label: 'Replay All', fontSize: 44, color: 0xe6c8ff,
      badge: actionBadge(this.o.device, 'topFace'), onClick: () => this.startReplay() }));
    add(new Button(this.scene, { x: cx, y: by, w: bw, h: 130, label: 'Next track', fontSize: 44, color: 0x5bd16a,
      badge: actionBadge(this.o.device, 'confirm'), onClick: () => this.nextTrack() }));
    add(new Button(this.scene, { x: cx + gap, y: by, w: bw, h: 130, label: 'Tracks', fontSize: 44, badge: actionBadge(this.o.device, 'back'), onClick: () => this.openPick() }));
    add(new Button(this.scene, { x: cx, y: by + 150, w: 3 * bw + 2 * (gap - bw), h: 110, label: 'Super Silly Strong', fontSize: 48, color: 0xff9ec8,
      badge: actionBadge(this.o.device, 'leftFace'), onClick: () => this.startSilly() }));
  }

  // ------------------------------------------------------------------ Super Silly Strong

  /** The finished track again with the solved answers at extra-high speed: it bounces and resets, never smashes. No rewards. */
  private startSilly(): void {
    const last = this.save.lastTrack;
    if (!last) return;
    const track = generateTrack(last.seed, last.level, { tricks: this.tricksFor(last.level), independent: last.independent, ...(last.op ? { op: last.op } : {}), ...(last.freestyle ? { freestyle: last.freestyle } : {}) });
    const answers = last.tricks === track.tricks ? last.answers
      : track.panels.map(({ problem }) => PROBLEM_KINDS[problem.ask].correct(problem));
    const flow = replayFlow(track, answers);
    if (!flow) return;
    this.o.audio.sfx('click');
    this.clearOverlay();
    this.track = track;
    this.flow = flow;
    this.replaying = true;
    this.legs = [];
    this.dropAllPanels();
    this.ensureGeometry(track.panels.length - 1);
    this.keepPanels(0);
    const outcomes = track.panels.map((p, i) => PROBLEM_KINDS[p.problem.ask].evaluate(p.problem, answers[i]));
    const play = new SillyPlayback(new SillyDriver({ geoms: this.geoms, outcomes, rest: (i) => this.restState(i), wallTopY: (i) => wallLayout(this.geoms[i], track.maxHeight, 'exit').y }));
    const first = play.first();
    this.car.root.setVisible(true).setAlpha(1);
    this.car.park(first.x, first.y);
    this.hud.setEnabled(false);
    this.hud.setRunAll(false);
    this.hud.hideEquation();
    this.frame = { ...frameAim(this.geoms[0], this.heightsFor(0), this.paneSize()) };
    this.frame = { ...this.frame, centerX: first.x + (this.o.rect.w / this.frame.zoom) * 0.3 };
    const { w } = this.o.rect;
    const banner = makeText(this.scene, this.hudX + w / 2, this.hudY + 130, STUNT_SILLY.banner, { size: 88, color: 0xff9ec8, stroke: 10 });
    this.overlay.push(banner);
    this.silly = { play, passed: new Set(), hold: 0, clock: 0, banner, off: null };
    this.lastFed = -1; this.lastLand = -1;
    this.syncActive(0);
    this.showReplayEquation(0);
    this.mode = 'run';
    this.trackMusic();
    this.sillyMusic(true);
    this.o.audio.sfx('engineRev');
    this.stopEngine = this.o.audio.loop('engine', { volume: 0.5 });
  }

  private stepSilly(dt: number): void {
    const sl = this.silly!;
    sl.clock += dt;
    sl.banner.setScale(1 + 0.06 * Math.sin(sl.clock * 6));
    if (sl.off) {
      // The finish line is behind the car: it drives on out of the screen (the camera stays put), then the card.
      const o = sl.off;
      o.t += dt;
      o.sample = { ...o.sample, x: o.sample.x + o.speed * dt };
      this.car.pose(o.sample);
      const edge = this.frame.centerX + this.paneSize().w / this.frame.zoom / 2 + STUNT_SILLY.driveOffPad;
      if (o.sample.x > edge || o.t > STUNT_SILLY.driveOffSec) this.sillyFinished();
      return;
    }
    if (sl.hold > 0) {
      // Just reset onto the track: the car blinks in place, then drives again.
      sl.hold -= dt;
      this.car.root.setAlpha(Math.floor(sl.clock * 14) % 2 ? 0.35 : 1);
      if (sl.hold <= 0) this.car.root.setAlpha(1);
      return;
    }
    const st = sl.play.tick(dt);
    const idx = sl.play.index;
    for (const e of st.events) {
      if (e.kind === 'done') {
        const s = st.attempt.samples, a = s[s.length - 1], b = s[Math.max(0, s.length - 2)];
        const v = a.t > b.t ? (a.x - b.x) / (a.t - b.t) : 0;
        sl.off = { sample: a, speed: Math.max(STUNT_GEOM.cruise, v), t: 0 };
        return;
      }
      this.lastFed = -1; this.lastLand = -1;
      if (e.kind === 'leg') { this.keepPanels(idx); this.syncActive(idx); this.showReplayEquation(idx); }
      else { this.o.audio.sfx('pop'); sl.hold = STUNT_SILLY.blinkSec; this.car.pose(sl.play.first()); this.frame = frameFollow(sl.play.first(), this.geoms[idx], this.heightsFor(idx), this.paneSize(), this.frame, 10, true); return; }
    }
    const s = st.sample;
    const geom = this.geoms[idx];
    const view = this.views[idx];
    if (!view) return;
    const samples = st.attempt.samples;
    const i = samples.indexOf(s);
    this.car.pose(s);
    const list = this.feats.get(view) ?? [];
    for (let k = this.lastFed + 1; k <= i; k++) {
      const q = samples[k];
      view.carAt?.(q);
      const f = list.find((x) => x.segment === q.segment);
      if (f) { const seg = geom.segments[q.segment]; f.v.carAt((q.x - seg.x0) / Math.max(1, seg.x1 - seg.x0), q); }
    }
    this.lastFed = i;
    if (s.land && i !== this.lastLand) {
      this.lastLand = i;
      if (s.land > 0.15) playWorkshopSfx(this.o.audio, s.land > 0.5 ? 'thud' : 'land', { volume: Math.min(1, 0.4 + s.land) });
      if (s.land > 0.5) this.o.audio.sfx('boing', { volume: 0.5 });
    }
    if (!sl.passed.has(idx) && s.x >= geom.exitWallX + geom.wallThick / 2 && s.y < geom.groundY + STUNT_SILLY.fallShowPx / 2) {
      sl.passed.add(idx);
      view.passWall();
      this.o.audio.sfx('whoosh');
    }
    const rollingOut = idx === this.track!.panels.length - 1 && s.x > this.bannerX(geom);
    if (!rollingOut) this.frame = frameFollow(s, geom, this.heightsFor(idx), this.paneSize(), this.frame, dt, true);
  }

  /** One shared music for both panes: player 1's pane (index 0) decides. */
  private setMusic(name: StuntMusicName): void { if (this.o.index === 0) { const m = getStuntMusic(this.scene.game); m.play(name); m.setRate(1); } }
  private menuMusic(): void { this.setMusic(stuntMusicFor(null)); }
  private trackMusic(): void { this.setMusic(stuntMusicFor(this.track?.theme ?? null)); }
  private sillyMusic(on: boolean): void { if (this.o.index === 0) getStuntMusic(this.scene.game).setRate(on ? STUNT_MUSIC.sillyRate : 1); }

  private endSilly(): void {
    this.sillyMusic(false);
    this.silly?.banner.destroy();
    this.silly = null;
    this.replaying = false;
    this.isReplayDone = false;
    if (this.flow) this.flow = { ...this.flow, phase: 'finish' };
    this.stopEngine?.(); this.stopEngine = null;
    this.car.root.setAlpha(1);
  }

  private sillyFinished(): void {
    this.endSilly();
    this.o.audio.sting('success');
    this.mode = 'done';
    this.scene.time.delayedCall(STUNT_PLAY.finishHold * 1000, () => this.showFinishCard(null, null, null));
  }

  /** Back / B: stop the run where it is. */
  private stopSilly(): void {
    this.endSilly();
    this.mode = 'done';
    this.showFinishCard(null, null, null);
  }

  private wait(sec: number): Promise<void> {
    return new Promise((resolve) => this.scene.time.delayedCall(sec * 1000, resolve));
  }

  private alive(): boolean { return !!this.scene.sys && this.scene.sys.isActive(); }

  destroy(): void {
    this.stopEngine?.();
    this.heldInput.dispose();
    this.clearOverlay();
    this.dropAllPanels();
    this.car.destroy();
    this.calc.destroy();
    this.hud.destroy();
    this.debug.destroy();
    this.scene.cameras.remove(this.worldCam);
    this.scene.cameras.remove(this.hudCam);
  }
}
