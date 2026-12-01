/**
 * Place-value reveal: the two values line up in columns at the centre of the pane (operator on the left, a line
 * under them), then each column resolves from the ones up (carry "1" over the next column, or a borrow: the left digit
 * goes down by one and "10" is added to the ones), and the answer digits appear under the line.
 * Own container in HUD space; never touches the bottom equation. Skippable (`skip()` or a tap).
 */
import Phaser from 'phaser';
import { makeText } from '../../workshop/ui/style';
import { STUNT_HUD } from '../config';
import { columnPlan, type ColumnPlan } from '../logic/columns';
import type { Equation } from '../core/types';

export class ColumnCalc {
  private c: Phaser.GameObjects.Container | null = null;
  private events: Phaser.Time.TimerEvent[] = [];
  private done: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly x0: number, private readonly y0: number, private readonly w: number, private readonly h: number) {}

  get active(): boolean { return !!this.c; }

  /** Plays the reveal for `eq` (its true result); resolves when it ends or is skipped. Resolves at once if it is not add/subtract. */
  play(eq: Equation): Promise<void> {
    const plan = columnPlan(eq.start, eq.op, eq.operand);
    if (!plan || this.c) return Promise.resolve();
    return new Promise((resolve) => { this.done = resolve; this.build(plan); });
  }

  skip(): void { this.finish(); }

  destroy(): void { this.finish(); }

  private finish(): void {
    for (const e of this.events) e.remove(false);
    this.events = [];
    if (this.c) { this.c.list.forEach((o) => this.scene.tweens.killTweensOf(o)); this.c.destroy(); this.c = null; }
    const d = this.done; this.done = null; d?.();
  }

  private build(plan: ColumnPlan): void {
    const K = STUNT_HUD.calc, S = STUNT_HUD.strip;
    const cols = plan.places;
    const cardW = Math.min(this.w - 60, (cols + 2) * K.colW + 120), cardH = K.rowH * 5 + 60;
    const cx = this.w / 2, cy = Math.min(this.h / 2 - 40, (this.h - S.h) / 2);
    const colX = (p: number): number => cx + ((cols - 1) / 2 - p) * K.colW + K.colW * 0.4;
    const opX = colX(cols - 1) - K.colW * 1.05;
    const yCarry = cy - K.rowH * 1.9, yA = cy - K.rowH * 0.85, yB = cy + K.rowH * 0.15, yLine = cy + K.rowH * 0.75, yR = cy + K.rowH * 1.45;
    const c = this.c = this.scene.add.container(this.x0, this.y0);
    const key = `stunt_calccard_${Math.round(cardW)}x${cardH}`;
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({}, false);
      g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, cardW, cardH, 36);
      g.fillStyle(K.back, 1).fillRoundedRect(8, 8, cardW - 16, cardH - 16, 30);
      g.generateTexture(key, Math.round(cardW), cardH); g.destroy();
    }
    const card = this.scene.add.image(cx, cy + 20, key).setAlpha(0);
    const tap = this.scene.add.rectangle(this.w / 2, this.h / 2, this.w, this.h, 0x000000, 0.001).setInteractive();
    tap.on('pointerdown', () => this.skip());
    c.add([tap, card]);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { c.add(o); return o; };
    const txt = (x: number, y: number, s: string, size: number, color: number): Phaser.GameObjects.Text => add(makeText(this.scene, x, y, s, { size, color, stroke: 0x1b1b3a, strokeW: 8 }).setAlpha(0));
    const at = (ms: number, fn: () => void): void => { this.events.push(this.scene.time.delayedCall(ms, () => { if (this.c) fn(); })); };
    const tw = (targets: object, cfg: Partial<Phaser.Types.Tweens.TweenBuilderConfig>): void => { this.scene.tweens.add({ targets, ...cfg } as Phaser.Types.Tweens.TweenBuilderConfig); };
    const pop = (t: Phaser.GameObjects.Text, ms = 260): void => { t.setAlpha(1).setScale(0.2); tw(t, { scale: 1, duration: ms, ease: 'Back.easeOut' }); };

    const his = plan.steps.map((st) => add(this.scene.add.rectangle(colX(st.place), cy + 20, K.colW - 8, K.rowH * 4.1, K.hi, 0.18).setAlpha(0)));
    tw(card, { alpha: 0.96, duration: K.introSec * 1000 });
    // Top and bottom digits fly in from the bottom equation.
    const fromY = this.h - S.h / 2;
    const aT: (Phaser.GameObjects.Text | null)[] = [], bT: (Phaser.GameObjects.Text | null)[] = [];
    for (const st of plan.steps) {
      for (const [list, d, y, fx] of [[aT, st.aDigit, yA, -0.25], [bT, st.bDigit, yB, 0.25]] as const) {
        if (d === null) { list.push(null); continue; }
        const t = txt(cx + fx * this.w * 0.5, fromY, String(d), K.font, 0xffffff);
        t.setAlpha(1).setScale(0.7);
        tw(t, { x: colX(st.place), y, scale: 1, duration: K.flySec * 1000, delay: K.introSec * 400, ease: 'Cubic.easeInOut' });
        list.push(t);
      }
    }
    const opT = txt(cx, fromY, plan.op === '+' ? '+' : '−', K.font, K.hi);
    opT.setAlpha(1).setScale(0.7);
    tw(opT, { x: opX, y: yB, scale: 1, duration: K.flySec * 1000, delay: K.introSec * 400, ease: 'Cubic.easeInOut' });
    const lineW = cols * K.colW + K.colW * 0.9;
    const line = add(this.scene.add.rectangle(cx + K.colW * 0.4, yLine, lineW, 10, 0xffffff).setAlpha(0).setOrigin(0.5));
    at((K.introSec + K.flySec) * 1000, () => tw(line, { alpha: 1, duration: 200 }));

    // One step per column.
    plan.steps.forEach((st, i) => {
      const t0 = (K.introSec + K.flySec + 0.25 + i * K.stepSec) * 1000, x = colX(st.place);
      const hi = his[i];
      at(t0, () => {
        tw(hi, { alpha: 1, duration: 150 });
        const top = aT[st.place], bottom = bT[st.place];
        if (plan.op === '-') {
          if (st.borrowIn && top && st.aReduced !== null) {
            top.setAlpha(0.35);
            const strike = add(this.scene.add.rectangle(x, yA, K.colW * 0.6, 8, K.carry).setAlpha(0));
            tw(strike, { alpha: 1, duration: 200 });
            pop(txt(x, yCarry + 40, String(st.aReduced), K.smallFont, K.carry));
          }
          if (st.borrowOut) {
            const ten = txt(x - K.colW * 0.5, yA - K.rowH * 0.55, '1', K.smallFont, K.carry);
            const from = colX(st.place + 1);
            ten.setAlpha(1).setPosition(from, yCarry + 40);
            tw(ten, { x: x - K.colW * 0.52, y: yA - K.rowH * 0.45, duration: 420, ease: 'Cubic.easeInOut' });
          }
        }
        if (top) tw(top, { scale: 1.15, duration: 160, yoyo: true });
        if (bottom) tw(bottom, { scale: 1.15, duration: 160, yoyo: true });
        at(t0 + 520, () => {
          if (st.digit !== null) pop(txt(x, yR, String(st.digit), K.font, K.good));
          if (st.carryOut) {
            const cr = txt(x, yR - 30, '1', K.smallFont, K.carry);
            cr.setAlpha(1).setScale(0.6);
            tw(cr, { x: colX(st.place + 1), y: yCarry + 40, scale: 1, duration: 420, ease: 'Cubic.easeInOut' });
          }
          tw(hi, { alpha: 0, duration: 300, delay: 250 });
        });
      });
    });
    const total = (K.introSec + K.flySec + 0.25 + plan.steps.length * K.stepSec + K.holdSec) * 1000;
    at(total, () => this.finish());
  }
}
