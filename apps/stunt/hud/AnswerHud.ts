/**
 * Per-pane HUD, drawn over the full-height track (no bars):
 *  - top: stars + panel progress (left), menu (right) (no equation: the numbers live on the course plates);
 *  - bottom: after a run, the tried equation flies down from the plates and shows big (`result`), cleared on `intro`;
 *  - bottom-left: GO and Run All;
 *  - under the gate: one big +1 / −1 pair (or + / − for operator panels), kept aligned below the exit wall
 *    as the camera pans (`placeUnderGate`). Holding +1 / −1 repeats (touch here, keys/pads in the pane).
 * Every control works by tap and by pad/keys (up/down changes the number, A/Space = GO).
 * Replays: `replayList` shows every equation of the track first.
 */
import Phaser from 'phaser';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { Button } from '../../workshop/ui/Button';
import { makeText } from '../../workshop/ui/style';
import { actionBadge } from './badges';
import { STUNT_HUD } from '../config';
import type { Answer, EntryAction, NumberEntry, Op, Panel } from '../core/types';
import { equationParts } from '../play/flow';

export interface AnswerHudHandlers {
  /** +1 / −1 tapped (one step; holding repeats through `touchHeld`). */
  onStep(action: 'up' | 'down'): void;
  onOperator(op: Op): void;
  onGo(): void;
  /** Rerun every solved panel from the start, then this one. */
  onRunAll(): void;
  onMenu(): void;
}

/** Where a plate's number is on screen (pane-local px) and its glyph height. */
export interface LabelAnchor { x: number; y: number; px: number }

interface Column { up: Button; down: Button }

const MINUS = '−';

/** Badge text for the confirm button on this device (null on touch). */
export function goBadge(device: DeviceId): string | null { return actionBadge(device, 'confirm'); }

export class AnswerHud {
  private readonly root: Phaser.GameObjects.Container;
  /** Gate-adjustment controls; their x follows the gate. */
  private readonly gate: Phaser.GameObjects.Container;
  /** Tokens of the live equation: start, op, operand, "=", result (the unknown replaced by the live answer). */
  private tokens: string[] = [];
  /** Bottom result equation (flies in after a run) and its tweened pieces. */
  private resultObjs: Phaser.GameObjects.Text[] = [];
  private columns: Column[] = [];
  private ops: { op: Op; button: Button }[] = [];
  private readonly go: Button;
  private readonly runAll: Button;
  private runAllOn = false;
  private readonly progress: Phaser.GameObjects.Text;
  private readonly stars: Phaser.GameObjects.Text;
  private controls: Phaser.GameObjects.GameObject[] = [];
  private panel: Panel | null = null;
  /** Width of the adjustment control group (for centering under the gate). */
  private groupW = 0;
  private readonly h: number;
  private readonly L: { bandH: number; btnW: number; btnH: number; btnFont: number; gap: number; goW: number; goH: number; goFont: number };

  /** `x0,y0` = top-left of this HUD's region in world space; `w,h` = pane size. */
  constructor(private readonly scene: Phaser.Scene, x0: number, y0: number, private readonly w: number, h: number,
    private readonly device: DeviceId, private readonly handlers: AnswerHudHandlers) {
    this.L = w < STUNT_HUD.compactBelow ? STUNT_HUD.compact : STUNT_HUD.full;
    this.root = scene.add.container(x0, y0);
    this.h = h;
    this.stars = makeText(scene, 24, STUNT_HUD.eqY, '', { size: STUNT_HUD.smallFont, color: 0xffd43b, stroke: 8 }).setOrigin(0, 0.5);
    // Progress sits under the stars (left), away from the ruler numbers near the gate.
    this.progress = makeText(scene, 24, STUNT_HUD.eqY + 66, '', { size: 44, color: 0xffffff, stroke: 8 }).setOrigin(0, 0.5);
    const menu = new Button(scene, { x: w - 24 - STUNT_HUD.menuW / 2, y: STUNT_HUD.eqY, w: STUNT_HUD.menuW, h: STUNT_HUD.menuW,
      label: '☰', fontSize: 44, onClick: () => handlers.onMenu() });
    this.root.add([this.stars, this.progress, menu]);
    this.gate = scene.add.container(0, h - this.L.bandH / 2);
    this.go = new Button(scene, { x: 0, y: 0, w: this.L.goW, h: this.L.goH, label: 'GO!', fontSize: this.L.goFont,
      color: STUNT_HUD.goColor, badge: goBadge(device), onClick: () => handlers.onGo() });
    this.runAll = new Button(scene, { x: 0, y: 0, w: this.L.goW, h: this.L.goH, label: 'Run all', fontSize: Math.round(this.L.goFont * 0.62),
      color: STUNT_HUD.runAllColor, badge: actionBadge(device, 'topFace'),
      onClick: () => handlers.onRunAll() }).setVisible(false);
    const { inset, left, gap } = STUNT_HUD.launchRow;
    const bottomY = h - this.L.goH / 2 - inset;
    this.go.setPosition(left + this.L.goW / 2, bottomY);
    this.runAll.setPosition(this.go.x + this.L.goW + gap, bottomY);
    this.root.add([this.gate, this.go, this.runAll]);
    const release = (): void => { this.touchDir = null; };
    scene.input.on('pointerup', release);
    scene.input.on('pointerupoutside', release);
    scene.input.on('gameout', release);
    this.releaseOff = () => { scene.input.off('pointerup', release); scene.input.off('pointerupoutside', release); scene.input.off('gameout', release); };
  }

  private touchDir: 'up' | 'down' | null = null;
  private releaseOff: () => void = () => undefined;
  private replayC: Phaser.GameObjects.Container | null = null;

  /** +1 / −1 held down by touch / mouse right now (only while the controls are on). */
  touchHeld(): 'up' | 'down' | null { return this.gate.visible ? this.touchDir : null; }

  /**
   * Replay intro: a card listing every equation of the track (solved), shown for `sec`, then it fades out.
   * Each line is "start op operand = result".
   */
  replayList(lines: readonly string[], sec: number): void {
    this.replayC?.destroy();
    const n = lines.length;
    const rowH = STUNT_HUD.replay.rowH, font = STUNT_HUD.replay.font;
    const cardW = Math.min(this.w - 60, 760), cardH = 130 + n * rowH + 40;
    const c = this.scene.add.container(this.w / 2, this.h / 2);
    c.add(this.scene.add.image(0, 0, boxTexture(this.scene, cardW, cardH, 0x14213d)).setAlpha(0.96));
    c.add(makeText(this.scene, 0, -cardH / 2 + 70, 'Replay!', { size: 64, color: 0xffd43b, stroke: 8 }));
    lines.forEach((line, i) => {
      c.add(makeText(this.scene, 0, -cardH / 2 + 150 + i * rowH + rowH / 2 - 20, line, { size: font, color: 0xffffff, stroke: 6 }));
    });
    this.root.add(c);
    this.replayC = c;
    c.setScale(0.7).setAlpha(0);
    this.scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 300, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: c, alpha: 0, scale: 0.9, delay: sec * 1000, duration: 400, onComplete: () => { c.destroy(); if (this.replayC === c) this.replayC = null; } });
  }

  /** Hide the gate controls and the equation (replay start). */
  hideEquation(): void { this.clearResult(); }

  /** Rebuild the gate controls for a new panel. */
  setPanel(panel: Panel, index: number, total: number): void {
    this.panel = panel;
    this.progress.setText(`${index + 1}/${total}`);
    for (const c of this.controls) c.destroy();
    this.controls = [];
    this.columns = [];
    this.ops = [];
    const L = this.L;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.gate.add(g); this.controls.push(g); return g; };
    if (panel.problem.ask === 'operator') {
      (['+', '-'] as Op[]).forEach((op, i) => {
        const button = add(new Button(this.scene, { x: i * (L.btnW + L.gap) + L.btnW / 2, y: 0, w: L.btnW, h: L.btnH * 2 + L.gap,
          label: op === '+' ? '+' : MINUS, fontSize: 96, badge: actionBadge(this.device, op === '+' ? 'left' : 'right'), onClick: () => this.handlers.onOperator(op) }));
        this.ops.push({ op, button });
      });
      this.groupW = 2 * L.btnW + L.gap;
    } else {
      const x = L.btnW / 2;
      const up = add(new Button(this.scene, { x, y: -(L.btnH + L.gap) / 2, w: L.btnW, h: L.btnH,
        label: '+1', fontSize: L.btnFont, color: STUNT_HUD.plusColor, badge: actionBadge(this.device, 'up'), onClick: () => this.handlers.onStep('up') }));
      const down = add(new Button(this.scene, { x, y: (L.btnH + L.gap) / 2, w: L.btnW, h: L.btnH,
        label: `${MINUS}1`, fontSize: L.btnFont, color: STUNT_HUD.minusColor, badge: actionBadge(this.device, 'down'), onClick: () => this.handlers.onStep('down') }));
      // Holding a button repeats: remember which one is pressed until the pointer lets go.
      up.on('pointerdown', () => { this.touchDir = 'up'; });
      down.on('pointerdown', () => { this.touchDir = 'down'; });
      this.columns.push({ up, down });
      this.groupW = L.btnW;
    }
  }

  /** Keep the controls centered under the gate's screen x (pane-local px), clamped inside the pane. */
  placeUnderGate(gateScreenX: number): void {
    // Reserve the bottom-left button row so gate adjustments cannot overlap it
    // when the exit gate is near the pane edge.
    const { inset } = STUNT_HUD.launchRow;
    const launchRight = (this.runAllOn ? this.runAll.x : this.go.x) + this.L.goW / 2;
    const left = Phaser.Math.Clamp(gateScreenX - this.groupW / 2, launchRight + inset, this.w - this.groupW - inset);
    this.gate.setX(left);
  }

  /** Show the live answer. */
  setAnswer(answer: Answer, entry: NumberEntry | null): void {
    if (!this.panel) return;
    const parts = equationParts(this.panel);
    const live = answer.kind === 'operator' ? (answer.op === '+' ? '+' : MINUS) : String(answer.value);
    const tokens = [parts.start, parts.op, parts.operand, '=', parts.result];
    const unknownAt = parts.unknown === 'op' ? 1 : parts.unknown === 'operand' ? 2 : 4;
    tokens[unknownAt] = live;
    this.tokens = tokens;
    for (const c of this.columns) {
      c.up.setEnabled(!entry || entry.digits[1] * 10 + entry.digits[0] < entry.max);
      c.down.setEnabled(!entry || entry.digits[1] * 10 + entry.digits[0] > entry.min);
    }
    for (const o of this.ops) o.button.setFocused(answer.kind === 'operator' && answer.op === o.op);
  }

  private clearResult(): void {
    for (const t of this.resultObjs) { this.scene.tweens.killTweensOf(t); t.destroy(); }
    this.resultObjs = [];
    if (this.resultBack) this.scene.tweens.killTweensOf(this.resultBack);
    this.resultBack?.destroy();
    this.resultBack = undefined;
    this.resultTimer?.remove(false);
  }
  private resultTimer?: Phaser.Time.TimerEvent;
  private resultBack?: Phaser.GameObjects.Image;

  /** New panel starts aiming: the bottom equation goes away. */
  intro(): void { this.clearResult(); }

  /**
   * Run ended: after the plates blink, copies of the start and end numbers fly from their board positions
   * (`from`, pane-local px; glyph height in px) to the bottom, and the whole tried equation forms there:
   * green on a pass, red on a miss. Text objects only (no live Graphics).
   */
  result(pass: boolean, from?: { start: LabelAnchor; end: LabelAnchor } | null): void {
    const R = STUNT_HUD.result;
    this.clearResult();
    if (this.tokens.length < 5) return;
    const color = pass ? '#5bd16a' : '#ff6b6b';
    const mk = (text: string): Phaser.GameObjects.Text => {
      const t = makeText(this.scene, 0, 0, text, { size: R.font, color: 0xffffff, stroke: 10 }).setColor(color).setDepth(50);
      this.root.add(t);
      this.resultObjs.push(t);
      return t;
    };
    // Dark backing (baked texture) so the numbers read over pillars and dirt; fades in with the flight.
    const backW = Math.ceil(((this.tokens.reduce((n, t) => n + 0.62 * R.font * t.length, 0)) + R.gap * 4 + 80) / 40) * 40;
    const back = this.scene.add.image(this.w / 2, this.h - R.bottomInset, boxTexture(this.scene, backW, R.font + 56, 0x14213d))
      .setAlpha(0).setDepth(49).setScale(Math.min(1, (this.w - 30) / backW));
    this.root.add(back);
    this.resultBack = back;
    this.scene.tweens.add({ targets: back, alpha: 0.82, delay: R.blinkMs, duration: R.flyMs });
    const objs = this.tokens.map(mk);
    const gap = R.gap;
    const total = objs.reduce((a, t) => a + t.width, 0) + gap * (objs.length - 1);
    const fit = Math.min(1, (this.w - 60) / Math.max(1, total));
    const y = this.h - R.bottomInset;
    let x = this.w / 2 - (total * fit) / 2;
    const dest = objs.map((t) => { const p = { x: x + (t.width * fit) / 2, y }; x += (t.width + gap) * fit; return p; });
    objs.forEach((t, i) => {
      t.setPosition(dest[i].x, dest[i].y).setScale(fit);
      const origin = i === 0 ? from?.start : i === 4 ? from?.end : null;
      if (origin) {
        const s0 = Math.max(fit, origin.px / R.font);
        t.setPosition(origin.x, origin.y).setScale(s0);
        this.scene.tweens.add({ targets: t, x: dest[i].x, y: dest[i].y, scale: fit, delay: R.blinkMs, duration: R.flyMs, ease: 'Cubic.easeInOut' });
      } else {
        t.setAlpha(0);
        this.scene.tweens.add({ targets: t, alpha: 1, delay: R.blinkMs + R.flyMs * 0.5, duration: R.flyMs * 0.5 });
      }
    });
    if (from) {
      // The copies sit on top of the plates while those blink; they only start moving after the blink.
      this.resultTimer = this.scene.time.delayedCall(R.blinkMs + R.flyMs, () => {
        if (pass) this.scene.tweens.add({ targets: objs, scale: fit * 1.1, duration: 160, yoyo: true, repeat: 1 });
        else this.scene.tweens.add({ targets: objs, x: '+=14', duration: 60, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' });
      });
    }
  }

  setStars(n: number): void { this.stars.setText(`★ ${n}`); }

  /** "Run all" appears once a panel has been solved. */
  setRunAll(on: boolean): void { this.runAllOn = on; this.runAll.setVisible(on && this.gate.visible); }

  /** Gate controls only while aiming. */
  setEnabled(on: boolean): void {
    this.gate.setVisible(on);
    this.go.setVisible(on);
    this.runAll.setVisible(on && this.runAllOn);
    this.go.setEnabled(on);
    this.runAll.setEnabled(on);
  }

  /** Visual feedback for a key/pad action. */
  flash(action: EntryAction | 'go'): void {
    if (action === 'go') { this.go.pulse(); this.runAll.pulse(); return; }
    const c = this.columns[0];
    if (!c) return;
    if (action === 'up') c.up.pulse();
    if (action === 'down') c.down.pulse();
  }

  destroy(): void { this.clearResult(); this.releaseOff(); this.root.destroy(); }
}

function boxTexture(scene: Phaser.Scene, w: number, h: number, fill: number): string {
  const key = `stunt_hudbox_${w}x${h}_${fill.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.fillStyle(0x1b1b3a, 1).fillRoundedRect(0, 0, w, h, 22);
  g.fillStyle(fill, 1).fillRoundedRect(6, 6, w - 12, h - 12, 18);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}
