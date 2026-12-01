/**
 * Per-pane HUD, drawn over the full-height track (no bars):
 *  - top: stars + panel progress (left), menu (right);
 *  - bottom: the full equation strip ("6 + 11 = ?", the unknown in a yellow box that shows the live answer), always
 *    visible; after a run it turns green (pulse) or red (shake) in place (`result`), plain again on `intro`;
 *  - bottom-left: GO and Run All (low, drawn over the strip);
 *  - under the gate: one big +1 / −1 pair (or + / − for operator panels), kept aligned below the exit wall
 *    as the camera pans (`placeUnderGate`). Holding +1 / −1 repeats (touch here, keys/pads in the pane).
 * Every control works by tap and by pad/keys (up/down changes the number, A/Space = GO).
 * Replays: `replayList` shows every equation of the track first.
 */
import Phaser from 'phaser';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { isMobile } from '../../../shared/device';
import { Button } from '../../workshop/ui/Button';
import { makeText } from '../../workshop/ui/style';
import { actionBadge } from './badges';
import { STUNT_HUD } from '../config';
import type { Answer, EntryAction, NumberEntry, Op, Panel } from '../core/types';
import { equationParts } from '../play/flow';

/** Where an on-course value is now, in pane-local screen px (`px` = its glyph size on screen). */
export interface ResultPoint { x: number; y: number; px: number }
/** The on-course values at the moment a run is tested (start in the entry bar, operation arrow, end in the exit bar). */
export interface ResultFrom { start?: ResultPoint; op?: ResultPoint; end?: ResultPoint }

export interface AnswerHudHandlers {
  /** +1 / −1 tapped (one step; holding repeats through `touchHeld`). */
  onStep(action: 'up' | 'down'): void;
  onOperator(op: Op): void;
  onGo(): void;
  /** Rerun every solved panel from the start, then this one. */
  onRunAll(): void;
  onMenu(): void;
}

interface Column { up: Button; down: Button }

const MINUS = '−';

/** Badge text for the confirm button on this device (null on touch). */
export function goBadge(device: DeviceId): string | null { return actionBadge(device, 'confirm'); }

export class AnswerHud {
  private readonly root: Phaser.GameObjects.Container;
  /** Gate-adjustment controls; their x follows the gate. */
  private readonly gate: Phaser.GameObjects.Container;
  private readonly eq: Phaser.GameObjects.Text[] = [];
  private readonly unknownBox: Phaser.GameObjects.Image;
  /** The bottom equation strip: backing + tokens (+ the pass/fail mark). */
  private readonly eqC: Phaser.GameObjects.Container;
  private readonly mark: Phaser.GameObjects.Text;
  private readonly cross: Phaser.GameObjects.Image;
  private copies: Phaser.GameObjects.Text[] = [];
  private resultTweens: Phaser.Tweens.Tween[] = [];
  private unknownW: number = STUNT_HUD.eqBoxW;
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
  private readonly mobile = isMobile();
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
    const S = STUNT_HUD.strip;
    const stripW = w;
    const back = scene.add.image(w / 2, h - S.h / 2, boxTexture(scene, Math.ceil(stripW / 40) * 40, S.h, 0x14213d)).setAlpha(S.backAlpha);
    this.eqC = scene.add.container(w / 2, h - S.h / 2);
    this.eqX = this.eqTarget = w / 2;
    this.unknownBox = scene.add.image(0, 0, boxTexture(scene, STUNT_HUD.eqBoxW, STUNT_HUD.eqBoxH, STUNT_HUD.unknownColor));
    this.eqC.add(this.unknownBox);
    this.cross = scene.add.image(0, 0, crossTexture(scene, STUNT_HUD.eqBoxW + 40, STUNT_HUD.eqBoxH + 24)).setVisible(false);
    for (let i = 0; i < 5; i++) {
      const t = makeText(scene, 0, 0, '', { size: STUNT_HUD.eqFont, color: 0xffffff, stroke: 10 });
      this.eq.push(t);
      this.eqC.add(t);
    }
    this.mark = makeText(scene, 0, 0, '', { size: STUNT_HUD.eqFont * 1.2, color: 0xffffff, stroke: 12 }).setVisible(false);
    this.eqC.add(this.cross);
    this.eqC.add(this.mark);
    this.root.add([back, this.eqC, this.stars, this.progress, menu]);
    this.gate = scene.add.container(0, h - this.L.bandH / 2);
    if (this.mobile) this.gate.setY(h - STUNT_HUD.strip.h / 2);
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
  hideEquation(): void { this.rest(); }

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
      if (this.mobile) {
        // Mobile: "+" left, "−" right, each as tall as the equation strip, at the bottom right beside it.
        const S = STUNT_HUD.strip, bw = STUNT_HUD.mobileStepW;
        const plus = add(new Button(this.scene, { x: bw / 2, y: 0, w: bw, h: S.h, label: '+', fontSize: 120, color: STUNT_HUD.plusColor,
          badge: null, onClick: () => this.handlers.onStep('up') }));
        const minus = add(new Button(this.scene, { x: bw * 1.5 + L.gap, y: 0, w: bw, h: S.h, label: MINUS, fontSize: 120, color: STUNT_HUD.minusColor,
          badge: null, onClick: () => this.handlers.onStep('down') }));
        plus.on('pointerdown', () => { this.touchDir = 'up'; });
        minus.on('pointerdown', () => { this.touchDir = 'down'; });
        this.columns.push({ up: plus, down: minus });
        this.groupW = 2 * bw + L.gap;
        return;
      }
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
    if (this.mobile && this.panel?.problem.ask !== 'operator') {
      const fixed = this.w - this.groupW - inset;
      this.gate.setX(fixed);
      this.dodgeEquation(fixed, fixed + this.groupW, launchRight + inset);
      return;
    }
    const left = Phaser.Math.Clamp(gateScreenX - this.groupW / 2, launchRight + inset, this.w - this.groupW - inset);
    this.gate.setX(left);
    this.dodgeEquation(left, left + this.groupW, launchRight + inset);
  }

  /** Equation centre x (pane-local); it slides aside when the gate controls would cover it. */
  private eqX = 0;
  private eqTarget = 0;

  /** Move the equation clear of the gate controls ([cl, cr]) toward the side with more room (shrinking it if neither side
   *  fits); eased, with a dead band so a moving gate does not make it jitter. */
  private dodgeEquation(cl: number, cr: number, minLeft: number): void {
    const margin = 24, base = this.baseScale(), full = Math.max(1, (this.eqWidth - 100) * base);
    const home = this.w / 2;
    let target = home, fit = 1;
    if (this.gate.visible && home + full / 2 > cl - margin && home - full / 2 < cr + margin) {
      const roomL = cl - margin - minLeft, roomR = this.w - margin - (cr + margin);
      const onRight = roomR >= roomL;
      fit = Math.min(1, Math.max(0.5, (onRight ? roomR : roomL) / full));
      const half = full * fit / 2;
      target = onRight ? cr + margin + half : cl - margin - half;
      target = Phaser.Math.Clamp(target, minLeft + half, this.w - margin - half);
    }
    if (Math.abs(target - this.eqTarget) > 4) this.eqTarget = target;
    if (Math.abs(fit - this.fitTarget) > 0.02) this.fitTarget = fit;
    if (this.resultBusy() || this.shaking) return;
    const d = this.eqTarget - this.eqX;
    this.eqX = Math.abs(d) < 0.5 ? this.eqTarget : this.eqX + d * 0.2;
    const df = this.fitTarget - this.fit;
    this.fit = Math.abs(df) < 0.005 ? this.fitTarget : this.fit + df * 0.2;
    this.eqC.setX(this.eqX).setScale(base * this.fit);
  }
  private fit = 1;
  private fitTarget = 1;
  private baseScale(): number { return Math.min(1, (this.w - 40) / Math.max(1, this.eqWidth)); }
  private shaking = false;

  /** Show the live answer in the bottom strip. */
  setAnswer(answer: Answer, entry: NumberEntry | null): void {
    if (!this.panel) return;
    const parts = equationParts(this.panel);
    const live = answer.kind === 'operator' ? (answer.op === '+' ? '+' : MINUS) : String(answer.value);
    const tokens = [parts.start, parts.op, parts.operand, '=', parts.result];
    const unknownAt = parts.unknown === 'op' ? 1 : parts.unknown === 'operand' ? 2 : 4;
    tokens[unknownAt] = live;
    const gap = STUNT_HUD.strip.gap;
    const widths = this.eq.map((t, i) => { t.setText(tokens[i]); return Math.max(t.width, i === unknownAt ? STUNT_HUD.eqBoxW : 0); });
    const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    let x = -total / 2;
    this.eq.forEach((t, i) => {
      t.setPosition(x + widths[i] / 2, 0).setColor(i === unknownAt ? '#1b1b3a' : '#ffffff').setStroke('#00000a', i === unknownAt ? 0 : 10);
      if (i === unknownAt) { this.unknownBox.setPosition(x + widths[i] / 2, 0); this.cross.setPosition(x + widths[i] / 2, 0); this.unknownW = widths[i]; }
      x += widths[i] + gap;
    });
    this.mark.setPosition(total / 2 + 70, 0);
    this.eqWidth = total + 160;
    this.eqC.setScale(this.baseScale() * this.fit);
    for (const c of this.columns) {
      c.up.setEnabled(!entry || entry.digits[1] * 10 + entry.digits[0] < entry.max);
      c.down.setEnabled(!entry || entry.digits[1] * 10 + entry.digits[0] > entry.min);
    }
    for (const o of this.ops) o.button.setFocused(answer.kind === 'operator' && answer.op === o.op);
  }

  private eqWidth = 600;

  /** The strip's resting look: no mark, no cross, all tokens in place. */
  private rest(): void {
    this.busyUntil = 0;
    this.scene.tweens.killTweensOf(this.eqC);
    this.shaking = false;
    for (const t of this.resultTweens) t.remove();
    this.resultTweens = [];
    this.copies.forEach((c) => c.destroy());
    this.copies = [];
    this.eq.forEach((t) => t.setAlpha(1));
    this.mark.setVisible(false);
    this.cross.setVisible(false);
    this.unknownBox.setTexture(boxTexture(this.scene, STUNT_HUD.eqBoxW, STUNT_HUD.eqBoxH, STUNT_HUD.unknownColor));
    this.eqC.setX(this.eqX).setAlpha(1).setScale(this.baseScale() * this.fit);
  }

  /** The answer was changed after a miss: drop the red X and tint, the box is in its normal aiming state again. */
  clearMiss(): void {
    if (this.resultBusy() || (!this.cross.visible && !this.mark.visible)) return;
    this.scene.tweens.killTweensOf(this.cross);
    this.cross.setVisible(false);
    this.mark.setVisible(false);
    this.unknownBox.setTexture(boxTexture(this.scene, STUNT_HUD.eqBoxW, STUNT_HUD.eqBoxH, STUNT_HUD.unknownColor));
  }

  /** New panel starts aiming (or back to aiming after a crash): the strip is plain again. */
  intro(): void {
    this.rest();
    this.eqC.setAlpha(0);
    this.scene.tweens.add({ targets: this.eqC, alpha: 1, duration: 260 });
  }

  /**
   * Run ended. With `from` (the on-course values): they shake, then copies fly down into the equation, then the strip
   * turns green (pulse) or red (shake) and a wrong answer is crossed out (the unknown value; a pass marks nothing).
   */
  result(pass: boolean, from?: ResultFrom): void {
    this.rest();
    const R = STUNT_HUD.result, src = from ? this.makeCopies(from) : [];
    this.busyUntil = this.scene.time.now + (R.shakeSec + R.flySec + 4 * R.staggerSec + 0.5) * 1000;
    if (!src.length) { this.settle(pass); return; }
    const hidden = src.map((c) => c.slot);
    hidden.forEach((i) => this.eq[i].setAlpha(0));
    const end = (): void => { this.copies.forEach((c) => c.destroy()); this.copies = []; hidden.forEach((i) => this.eq[i].setAlpha(1)); this.settle(pass); };
    const track = (t: Phaser.Tweens.Tween): Phaser.Tweens.Tween => { this.resultTweens.push(t); return t; };
    const shake = track(this.scene.tweens.addCounter({ from: 0, to: 1, duration: R.shakeSec * 1000,
      onUpdate: (tw) => { const k = 1 - tw.getValue()!; src.forEach((c, i) => c.t.setPosition(c.x0 + Math.sin(tw.getValue()! * R.shakeHz * Math.PI * 2 + i) * R.shakeAmpPx * k, c.y0)); },
      onComplete: () => {
        let left = src.length;
        src.forEach((c, i) => {
          const to = this.slotPos(c.slot);
          track(this.scene.tweens.add({ targets: c.t, x: to.x, y: to.y, scale: to.scale, delay: i * R.staggerSec * 1000, duration: R.flySec * 1000, ease: 'Cubic.easeInOut',
            onComplete: () => { c.t.destroy(); this.eq[c.slot].setAlpha(1); if (--left === 0) end(); } }));
        });
      } }));
    void shake;
  }

  /** True while the last result animation (shake, fly, mark) is still playing. */
  resultBusy(): boolean { return this.scene.time.now < this.busyUntil; }
  private busyUntil = 0;

  /** Strip look after the values arrived. */
  private settle(pass: boolean): void {
    this.unknownBox.setTexture(boxTexture(this.scene, STUNT_HUD.eqBoxW, STUNT_HUD.eqBoxH, pass ? STUNT_HUD.passTint : STUNT_HUD.failTint));
    const s0 = this.eqC.scale;
    if (pass) {
      this.mark.setText('✓').setColor('#5bd16a').setVisible(true);
      this.scene.tweens.add({ targets: this.eqC, scale: s0 * 1.12, duration: 160, yoyo: true, repeat: 1 });
      return;
    }
    // The wrong value (sum / difference, operand, or operator) gets a thick see-through X; the digits stay readable.
    const w = this.unknownW + 40;
    this.cross.setTexture(crossTexture(this.scene, w, STUNT_HUD.eqBoxH + 24)).setVisible(true).setScale(1.5).setAlpha(0);
    this.scene.tweens.add({ targets: this.cross, scale: 1, alpha: 1, duration: 180, ease: 'Back.easeOut' });
    this.shaking = true;
    this.scene.tweens.add({ targets: this.eqC, x: this.eqX + 26, duration: 60, yoyo: true, repeat: 4, ease: 'Sine.easeInOut',
      onComplete: () => { this.shaking = false; this.eqC.setX(this.eqX); }, onStop: () => { this.shaking = false; } });
  }

  /** Pane-local centre and scale of equation token `i` (for the flying copies). */
  private slotPos(i: number): { x: number; y: number; scale: number } {
    const k = this.eqC.scale;
    return { x: this.eqC.x + this.eq[i].x * k, y: this.eqC.y + this.eq[i].y * k, scale: k };
  }

  /** Text copies of the on-course values, in the same size and font, at their course positions. */
  private makeCopies(from: ResultFrom): { t: Phaser.GameObjects.Text; slot: number; x0: number; y0: number }[] {
    const out: { t: Phaser.GameObjects.Text; slot: number; x0: number; y0: number }[] = [];
    const base = STUNT_HUD.eqFont;
    const clampP = (p: ResultPoint): ResultPoint => ({ ...p, x: Phaser.Math.Clamp(p.x, 40, this.w - 40), y: Phaser.Math.Clamp(p.y, 40, this.h - 40) });
    const make = (slot: number, x: number, y: number, k: number): void => {
      const t = makeText(this.scene, x, y, this.eq[slot].text, { size: base, color: 0xffffff, stroke: 10 }).setScale(k);
      this.root.add(t); this.copies.push(t);
      out.push({ t, slot, x0: x, y0: y });
    };
    const st = from.start && clampP(from.start), en = from.end && clampP(from.end);
    if (st) make(0, st.x, st.y, st.px / base);
    if (en) make(4, en.x, en.y, en.px / base);
    const op = from.op ? clampP(from.op) : st && en ? { x: (st.x + en.x) / 2, y: (st.y + en.y) / 2, px: st.px } : undefined;
    if (op) {
      const k = op.px / base;
      make(1, 0, op.y, k); make(2, 0, op.y, k);
      const a = out[out.length - 2], b = out[out.length - 1];
      const wa = a.t.width * k, wb = b.t.width * k, total = wa + op.px * 0.3 + wb;
      a.x0 = op.x - total / 2 + wa / 2; b.x0 = op.x + total / 2 - wb / 2;
      a.t.setX(a.x0); b.t.setX(b.x0);
    }
    return out;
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

  destroy(): void { this.scene.tweens.killTweensOf(this.eqC); this.releaseOff(); this.root.destroy(); }
}

function boxTexture(scene: Phaser.Scene, w: number, h: number, fill: number): string {
  const key = `stunt_hudbox2_${w}x${h}_${fill.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  // White rim, dark border, light fill: the border always contrasts with the fill and with the dark strip behind.
  g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, w, h, 24);
  g.fillStyle(STUNT_HUD.boxBorder, 1).fillRoundedRect(4, 4, w - 8, h - 8, 20);
  g.fillStyle(fill, 1).fillRoundedRect(11, 11, w - 22, h - 22, 14);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

/** A thick, see-through red X (dark under-stroke) for a wrong value; baked once per size. */
function crossTexture(scene: Phaser.Scene, w: number, h: number): string {
  const key = `stunt_hudx_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false), m = 16;
  const strokes = (width: number, color: number, alpha: number): void => {
    g.lineStyle(width, color, alpha);
    g.lineBetween(m, m, w - m, h - m); g.lineBetween(w - m, m, m, h - m);
  };
  strokes(26, 0x1b1b3a, 0.25);
  strokes(16, 0xe03131, 0.5);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}
