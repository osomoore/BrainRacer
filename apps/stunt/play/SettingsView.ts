/**
 * Settings panel (pane-sized, drawn in the pane's HUD space like the Garage). Rows: Addition / Subtraction / Both (all
 * levels; Both = continuous problems, one operator = independent problems), the Freestyle block (Show calculation and
 * a range slider 30..100 in steps of 10) and Back.
 * Pad / keys: up/down move between rows, left/right change the focused row, confirm toggles or cycles, back closes.
 * Touch: tap a box, a slider notch (or drag across them), or an operation. Every change is saved through `onChange`.
 */
import Phaser from 'phaser';
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import { Button } from '../../workshop/ui/Button';
import { COLORS, makeText } from '../../workshop/ui/style';
import { STUNT_SETTINGS } from '../config';
import type { FreestyleOp, StuntPlayerSave } from '../core/types';
import type { PromptChip } from '../../workshop/ui/input';
import { actionBadge } from '../hud/badges';
import { FREESTYLE_OPS, withSettings } from '../logic/save';

export interface SettingsRect { x: number; y: number; w: number; h: number }
export interface SettingsOptions {
  onChange(save: StuntPlayerSave): void;
  onClose(): void;
  device?: DeviceId;
  sfx?(name: 'click' | 'select'): void;
  depth?: number;
}

type Row = 'op' | 'showCalc' | 'range' | 'back';
const ROWS: readonly Row[] = ['op', 'showCalc', 'range', 'back'];
const OP_LABEL: Record<FreestyleOp, string> = { add: 'Addition', sub: 'Subtraction', both: 'Both' };
const GREEN = 0x5bd16a, MINT = 0xbdf2c4, PAPER = 0xffffff;

export class SettingsView {
  private save: StuntPlayerSave;
  private cursor = 0;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private readonly depth: number;

  constructor(private readonly scene: Phaser.Scene, private readonly rect: SettingsRect, save: StuntPlayerSave, private readonly o: SettingsOptions) {
    this.save = save;
    this.depth = o.depth ?? 100;
    this.render();
  }

  /** Pad / keyboard. */
  action(a: DeviceAction): void {
    const row = ROWS[this.cursor];
    const s = this.save.settings;
    if (a === 'back' || a === 'menu') { this.close(); return; }
    if (a === 'up' || a === 'down') {
      const next = Math.max(0, Math.min(ROWS.length - 1, this.cursor + (a === 'up' ? -1 : 1)));
      if (next !== this.cursor) { this.cursor = next; this.o.sfx?.('select'); this.render(); }
      return;
    }
    if (a === 'left' || a === 'right') {
      const dir = a === 'left' ? -1 : 1;
      if (row === 'range') this.setRange(s.freestyleMax + dir * STUNT_SETTINGS.freestyle.step);
      else if (row === 'op') this.setOp(FREESTYLE_OPS[(FREESTYLE_OPS.indexOf(s.op) + dir + FREESTYLE_OPS.length) % FREESTYLE_OPS.length]);
      else if (row === 'showCalc') this.toggle(dir > 0);
      return;
    }
    if (a === 'confirm') {
      if (row === 'back') this.close();
      else if (row === 'showCalc') this.toggle();
      else if (row === 'op') this.setOp(FREESTYLE_OPS[(FREESTYLE_OPS.indexOf(s.op) + 1) % FREESTYLE_OPS.length]);
    }
  }

  destroy(): void {
    for (const g of this.objs) g.destroy();
    this.objs = [];
  }

  private close(): void { this.o.sfx?.('click'); this.o.onClose(); }

  private change(patch: Partial<StuntPlayerSave['settings']>): void {
    this.save = withSettings(this.save, patch);
    this.o.sfx?.('click');
    this.o.onChange(this.save);
    this.render();
  }

  private toggle(to?: boolean): void {
    const now = this.save.settings.showCalc;
    if (to !== undefined && to === now) return;
    this.change({ showCalc: to ?? !now });
  }

  private setRange(v: number): void {
    const { min, max } = STUNT_SETTINGS.freestyle;
    const next = Math.max(min, Math.min(max, v));
    if (next !== this.save.settings.freestyleMax) this.change({ freestyleMax: next });
  }

  private setOp(op: FreestyleOp): void { if (op !== this.save.settings.op) this.change({ op }); }

  /** Rebuild every object (cheap: a handful of buttons). */
  private render(): void {
    this.destroy();
    const { x, y, w, h } = this.rect;
    const d = this.depth;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.objs.push(g); return g; };
    const s = this.save.settings;
    const cx = x + w / 2;
    const focus = (r: Row): boolean => ROWS[this.cursor] === r;
    const confirmBadge = (r: Row): PromptChip | null => (this.o.device && focus(r) ? actionBadge(this.o.device, r === 'back' ? 'back' : 'confirm') : null);
    const bw = Math.min(w - 100, 900);
    const dep = <T extends Phaser.GameObjects.GameObject & { setDepth(v: number): T }>(g: T, extra = 1): T => g.setDepth(d + extra);

    add(this.scene.add.rectangle(cx, y + h / 2, w, h, 0x14213d, 0.96)).setDepth(d);
    dep(add(makeText(this.scene, cx, y + 80, 'Settings', { size: 64, color: 0xffd43b, stroke: 8 })));

    // Operation for every level.
    dep(add(makeText(this.scene, cx, y + 175, 'Operations', { size: 48, color: 0xffd43b, stroke: 6 })), 2);
    const gap = 16, ow = (bw - gap * 2) / 3, oy = y + 270;
    FREESTYLE_OPS.forEach((op, i) => {
      const sel = op === s.op;
      const ob = add(new Button(this.scene, { x: cx - ow - gap + i * (ow + gap), y: oy, w: ow, h: 120, label: OP_LABEL[op], fontSize: 44, color: sel ? GREEN : PAPER,
        textColor: sel ? 0xffffff : COLORS.ink, badge: i === 1 ? confirmBadge('op') : null, onClick: () => { this.cursor = ROWS.indexOf('op'); this.setOp(op); } }));
      ob.setDepth(d + 2).setFocused(sel && focus('op'));
    });

    // Freestyle block.
    const top = y + 380, hh = 450;
    dep(add(this.scene.add.rectangle(cx, top + hh / 2, bw, hh, 0x22345e, 1).setStrokeStyle(6, 0xffd43b)));
    dep(add(makeText(this.scene, cx, top + 45, 'Freestyle only', { size: 48, color: 0xffd43b, stroke: 6 })), 2);

    const cbw = bw - 60, cby = top + 150, on = s.showCalc;
    const cb = add(new Button(this.scene, { x: cx, y: cby, w: cbw, h: 130, label: 'Show calculation', fontSize: 48, sub: 'Shows how to work it out', color: on ? MINT : PAPER,
      badge: confirmBadge('showCalc'), onClick: () => { this.cursor = ROWS.indexOf('showCalc'); this.toggle(); } }));
    cb.setDepth(d + 2).setFocused(focus('showCalc'));
    const bx = cx - cbw / 2 + 64;
    dep(add(this.scene.add.rectangle(bx, cby, 70, 70, on ? GREEN : PAPER).setStrokeStyle(8, COLORS.ink)), 3);
    if (on) dep(add(makeText(this.scene, bx, cby - 2, '✓', { size: 56, color: PAPER, stroke: 6 })), 4);

    const { min, max, step } = STUNT_SETTINGS.freestyle;
    const rangeFocus = focus('range');
    dep(add(makeText(this.scene, cx, top + 270, `Numbers up to ${s.freestyleMax}`, { size: 48, color: rangeFocus ? 0xffd43b : 0xffffff, stroke: 6 })), 2);
    const n = (max - min) / step + 1;
    const trackW = bw - 120, slot = trackW / n, ty = top + 365;
    const x0 = cx - trackW / 2;
    dep(add(this.scene.add.rectangle(cx, ty, trackW - slot, 18, 0x8fd3ff).setStrokeStyle(4, COLORS.ink)), 2);
    for (let i = 0; i < n; i++) {
      const v = min + i * step;
      const nx = x0 + slot * (i + 0.5);
      const sel = v === s.freestyleMax;
      const notch = dep(add(this.scene.add.circle(nx, ty, sel ? 34 : 20, sel ? 0xffd43b : v < s.freestyleMax ? 0x8fd3ff : 0xffffff).setStrokeStyle(sel ? 8 : 5, COLORS.ink)), 3);
      // Touch: tap a notch, or drag across them.
      const hit = dep(add(this.scene.add.rectangle(nx, ty, slot, 110, 0xffffff, 0.001).setInteractive({ useHandCursor: true })), 4);
      hit.on('pointerdown', () => { this.cursor = ROWS.indexOf('range'); this.setRange(v); });
      hit.on('pointerover', (p: Phaser.Input.Pointer) => { if (p.isDown) this.setRange(v); });
      if (sel && rangeFocus) notch.setStrokeStyle(10, COLORS.focus);
    }
    if (rangeFocus && this.o.device) dep(add(makeText(this.scene, x + 80, top + 270, '◀ ▶', { size: 44, color: 0xffd43b, stroke: 6 })), 2);

    const back = add(new Button(this.scene, { x: cx, y: y + h - 110, w: 360, h: 130, label: 'Back', fontSize: 56, color: 0x8fd3ff,
      badge: confirmBadge('back'), onClick: () => this.close() }));
    back.setDepth(d + 1).setFocused(focus('back'));
  }
}
