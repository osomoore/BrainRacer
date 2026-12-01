/**
 * Place-value reveal: the two values line up in columns at the centre of the pane (operator on the left, a line
 * under them), then it runs step by step, each waiting for a press or tap: a borrow (the left digit goes down by one, "10" is added
 * to the ones), a column's result digit, a carry into the next column. One more press closes the card.
 * Own container in HUD space; never touches the bottom equation. `skip()` closes it at once.
 */
import Phaser from 'phaser';
import { makeText } from '../../workshop/ui/style';
import { STUNT_HUD } from '../config';
import { columnPlan, revealBeats, type ColumnPlan, type RevealBeat } from '../logic/columns';
import type { Equation } from '../core/types';

export class ColumnCalc {
  private c: Phaser.GameObjects.Container | null = null;
  private events: Phaser.Time.TimerEvent[] = [];
  private done: (() => void) | null = null;
  private advanceFn: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly x0: number, private readonly y0: number, private readonly w: number, private readonly h: number, private readonly badge: string | null = null) {}

  get active(): boolean { return !!this.c; }

  /** Plays the reveal for `eq` (its true result); resolves when it ends or is skipped. Resolves at once if it is not add/subtract. */
  play(eq: Equation): Promise<void> {
    const plan = columnPlan(eq.start, eq.op, eq.operand);
    if (!plan || this.c) return Promise.resolve();
    return new Promise((resolve) => { this.done = resolve; this.build(plan); });
  }

  /** Confirm / tap: run the next step (the last press closes the card). */
  advance(): void { this.advanceFn?.(); }

  /** Back / menu: close the whole reveal. */
  skip(): void { this.finish(); }

  destroy(): void { this.finish(); }

  private finish(): void {
    for (const e of this.events) e.remove(false);
    this.events = []; this.advanceFn = null;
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
    tap.on('pointerdown', () => this.advance());
    c.add([tap, card]);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { c.add(o); return o; };
    const txt = (x: number, y: number, s: string, size: number, color: number): Phaser.GameObjects.Text => add(makeText(this.scene, x, y, s, { size, color, stroke: 0x1b1b3a, strokeW: 8 }).setAlpha(0));
    const at = (ms: number, fn: () => void): void => { this.events.push(this.scene.time.delayedCall(ms, () => { if (this.c) fn(); })); };
    const tw = (targets: object, cfg: Partial<Phaser.Types.Tweens.TweenBuilderConfig>): void => { this.scene.tweens.add({ targets, ...cfg } as Phaser.Types.Tweens.TweenBuilderConfig); };
    const pop = (t: Phaser.GameObjects.Text, ms = 260): Phaser.GameObjects.Text => { t.setAlpha(1).setScale(0.2); tw(t, { scale: 1, duration: ms, ease: 'Back.easeOut' }); return t; };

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

    // Press-to-advance beats (see revealBeats): borrow, place (write the digit), carry.
    const beats = revealBeats(plan);
    const rT: (Phaser.GameObjects.Text | null)[] = plan.steps.map(() => null);
    const carryT: (Phaser.GameObjects.Text | null)[] = plan.steps.map(() => null);
    let lit: Phaser.GameObjects.Rectangle | null = null;
    const light = (p: number): void => {
      if (lit && lit !== his[p]) tw(lit, { alpha: 0, duration: 200 });
      lit = his[p]; tw(lit, { alpha: 1, duration: 150 });
    };
    const writeDigit = (p: number): void => { const d = plan.steps[p].digit; if (d !== null && !rT[p]) rT[p] = pop(txt(colX(p), yR, String(d), K.font, K.good)); };
    const run = (b: RevealBeat): void => {
      const st = plan.steps[b.place], x = colX(b.place);
      if (b.kind === 'borrow') {
        const q = b.place + 1, nx = plan.steps[q], from = colX(q), top = aT[q];
        light(q);
        if (top) top.setAlpha(0.35);
        const strike = add(this.scene.add.rectangle(from, yA, K.colW * 0.6, 8, K.carry).setAlpha(0));
        tw(strike, { alpha: 1, duration: 200 });
        pop(txt(from, yCarry + 40, String(Math.max(0, (nx.aReduced ?? 0) < 0 ? 9 : nx.aReduced ?? 0)), K.smallFont, K.carry));
        const ten = txt(x - K.colW * 0.5, yA - K.rowH * 0.45, '1', K.smallFont, K.carry);
        ten.setAlpha(1).setPosition(from, yCarry + 40);
        tw(ten, { x: x - K.colW * 0.52, y: yA - K.rowH * 0.45, duration: 420, delay: 250, ease: 'Cubic.easeInOut' });
      } else if (b.kind === 'place') {
        light(b.place);
        for (const o of [aT[b.place], bT[b.place]]) if (o) tw(o, { scale: 1.15, duration: 160, yoyo: true });
        at(450, () => {
          writeDigit(b.place);
          if (st.carryOut) {
            const cr = txt(x, yR - 30, '1', K.smallFont, K.carry);
            cr.setAlpha(1).setScale(0.6); carryT[b.place] = cr;
          }
        });
      } else {
        const nxt = b.place + 1, cr = carryT[b.place];
        light(nxt);
        if (cr) tw(cr, { x: colX(nxt), y: yCarry + 40, scale: 1, duration: 420, ease: 'Cubic.easeInOut' });
        at(450, () => writeDigit(nxt));
      }
    };
    // Hint + input: every press (or tap) runs the next beat; after the last one the result waits for one more press.
    const hint = add(makeText(this.scene, cx, cy + 20 + cardH / 2 - 52, this.badge ? `Press ${this.badge}` : 'Tap', { size: K.hintFont, color: K.hi, stroke: 0x1b1b3a, strokeW: 8 }).setAlpha(0));
    tw(hint, { alpha: 1, scale: 1.08, duration: 600, yoyo: true, repeat: -1, delay: (K.introSec + K.flySec) * 1000 });
    let ready = false, next = 0;
    this.advanceFn = (): void => {
      if (!ready) return;
      if (next < beats.length) run(beats[next++]);
      else this.finish();
    };
    at((K.introSec + K.flySec) * 1000, () => { ready = true; });
  }
}
