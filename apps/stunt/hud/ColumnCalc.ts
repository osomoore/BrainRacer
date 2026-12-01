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
    const mainW = (cols + 1) * K.colW + 40;
    const cardW = Math.min(this.w - 40, mainW + K.subW + 60), cardH = K.rowH * 5 + 60;
    const cardCx = this.w / 2, cy = Math.min(this.h / 2 - 40, (this.h - S.h) / 2);
    const cx = cardCx - cardW / 2 + 30 + mainW / 2, subCx = cardCx + cardW / 2 - 25 - K.subW / 2;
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
    const card = this.scene.add.image(cardCx, cy + 20, key).setAlpha(0);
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
        const t = txt(this.w / 2 + fx * this.w * 0.5, fromY, String(d), K.font, 0xffffff);
        t.setAlpha(1).setScale(0.7);
        tw(t, { x: colX(st.place), y, scale: 1, duration: K.flySec * 1000, delay: K.introSec * 400, ease: 'Cubic.easeInOut' });
        list.push(t);
      }
    }
    const opT = txt(this.w / 2, fromY, plan.op === '+' ? '+' : '−', K.font, K.hi);
    opT.setAlpha(1).setScale(0.7);
    tw(opT, { x: opX, y: yB, scale: 1, duration: K.flySec * 1000, delay: K.introSec * 400, ease: 'Cubic.easeInOut' });
    const lineW = cols * K.colW + K.colW * 0.9;
    const line = add(this.scene.add.rectangle(cx + K.colW * 0.4, yLine, lineW, 10, 0xffffff).setAlpha(0).setOrigin(0.5));
    at((K.introSec + K.flySec) * 1000, () => tw(line, { alpha: 1, duration: 200 }));

    // Press-to-advance beats (see revealBeats): borrow, place (the column as its own little problem), carry.
    const beats = revealBeats(plan);
    const rT: (Phaser.GameObjects.Text | null)[] = plan.steps.map(() => null);
    const carryT: (Phaser.GameObjects.Text | null)[] = plan.steps.map(() => null);
    const reducedT: (Phaser.GameObjects.Text | null)[] = plan.steps.map(() => null);
    let subTokens: Phaser.GameObjects.Text[] = [];
    let lit: Phaser.GameObjects.Rectangle | null = null;
    const light = (p: number): void => {
      if (lit && lit !== his[p]) tw(lit, { alpha: 0, duration: 200 });
      lit = his[p]; tw(lit, { alpha: 1, duration: 150 });
    };
    const clearSub = (): void => {
      for (const t of subTokens) tw(t, { alpha: 0, duration: 200, onComplete: () => t.destroy() });
      subTokens = [];
    };
    const writeDigit = (p: number): void => { const d = plan.steps[p].digit; if (d !== null && !rT[p]) rT[p] = pop(txt(colX(p), yR, String(d), K.font, K.good)); };
    const stepMs = K.stepSec * 1000, moveMs = K.moveSec * 1000;
    let busy = false, next = 0;
    let showOk: () => void = () => undefined;
    const idle = (ms: number): void => {
      busy = true;
      at(ms, () => { busy = false; if (next >= beats.length) showOk(); });
    };
    const runPlace = (b: RevealBeat): void => {
      const st = plan.steps[b.place], sub = b.sub!, p = b.place, sym = sub.op === '+' ? '+' : '\u2212';
      light(p); clearSub();
      const subY = cy + 20;
      // Sources of the copies: the main digits (the reduced digit / the carry marker when one was worked in).
      const pos = (o: Phaser.GameObjects.Text | null, fx: number, fy: number): { x: number; y: number } => (o ? { x: o.x, y: o.y } : { x: fx, y: fy });
      const topSrc = !st.borrowOut && st.borrowIn ? pos(reducedT[p], colX(p), yCarry + 40) : pos(aT[p], colX(p), yA);
      const srcs = [topSrc, pos(bT[p], colX(p), yB), pos(carryT[p - 1] ?? null, colX(p), yCarry + 40)];
      const items: { s: string; color: number; src: { x: number; y: number } | null }[] = [];
      sub.terms.forEach((v, i) => {
        if (i > 0) items.push({ s: sym, color: K.hi, src: null });
        const isCarry = sub.carryTerm && i === sub.terms.length - 1;
        items.push({ s: String(v), color: isCarry ? K.carry : 0xffffff, src: isCarry ? srcs[2] : srcs[Math.min(i, 1)] });
      });
      items.push({ s: '=', color: K.hi, src: null }, { s: String(sub.result), color: K.good, src: null });
      const toks = items.map((it) => txt(0, 0, it.s, K.subFont, it.color));
      const total = toks.reduce((a, t) => a + t.width, 0) + 14 * (toks.length - 1);
      let xx = subCx - total / 2;
      const slots = toks.map((t) => { const x = xx + t.width / 2; xx += t.width + 14; return x; });
      toks.forEach((t, j) => at(j * stepMs, () => {
        const src = items[j].src;
        if (src) { t.setPosition(src.x, src.y).setAlpha(1).setScale(1.25); tw(t, { x: slots[j], y: subY, scale: 1, duration: stepMs * 0.9, ease: 'Cubic.easeInOut' }); }
        else { t.setPosition(slots[j], subY); pop(t, 220); }
      }));
      subTokens = toks;
      const res = toks[toks.length - 1], tRes = (toks.length - 1) * stepMs + 220 + K.holdSec * 1000;
      at(tRes, () => {
        if (sub.fade) { tw(res, { alpha: 0, scale: 1.5, duration: 600 }); return; }
        const d = txt(res.x, res.y, String(st.digit), K.font, K.good);
        d.setAlpha(1);
        tw(d, { x: colX(p), y: yR, duration: moveMs, ease: 'Cubic.easeInOut' });
        rT[p] = d;
        tw(res, { alpha: 0.3, duration: 300 });
        if (st.carryOut) {
          const cr = txt(res.x, res.y, '1', K.smallFont, K.carry);
          cr.setAlpha(1); carryT[p] = cr;
          tw(cr, { x: colX(p), y: yR - 30, scale: 0.6, duration: moveMs, ease: 'Cubic.easeInOut' });
        }
      });
      idle(tRes + moveMs + 150);
    };
    const run = (b: RevealBeat): void => {
      const x = colX(b.place);
      if (b.kind === 'borrow') {
        clearSub();
        const q = b.place + 1, nx = plan.steps[q], from = colX(q), top = aT[q];
        light(q);
        if (top) top.setAlpha(0.35);
        const strike = add(this.scene.add.rectangle(from, yA, K.colW * 0.6, 8, K.carry).setAlpha(0));
        tw(strike, { alpha: 1, duration: 200 });
        reducedT[q] = pop(txt(from, yCarry + 40, String(Math.max(0, (nx.aReduced ?? 0) < 0 ? 9 : nx.aReduced ?? 0)), K.smallFont, K.carry));
        const ten = txt(x - K.colW * 0.5, yA - K.rowH * 0.45, '1', K.smallFont, K.carry);
        ten.setAlpha(1).setPosition(from, yCarry + 40);
        tw(ten, { x: x - K.colW * 0.52, y: yA - K.rowH * 0.45, duration: 420, delay: 250, ease: 'Cubic.easeInOut' });
        idle(800);
      } else if (b.kind === 'place') {
        runPlace(b);
      } else {
        clearSub();
        const nxt = b.place + 1, cr = carryT[b.place], nst = plan.steps[nxt];
        light(nxt);
        if (cr) tw(cr, { x: colX(nxt), y: yCarry + 40, scale: 1, duration: 420, ease: 'Cubic.easeInOut' });
        if (nst.aDigit === null && nst.bDigit === null) at(450, () => writeDigit(nxt));
        idle(900);
      }
    };
    // Hint + input: every press (or tap) runs the next beat; when all are done an OK button waits for the last press.
    const hint = add(makeText(this.scene, cx, cy + 20 + cardH / 2 - 52, this.badge ? `Press ${this.badge}` : 'Tap', { size: K.hintFont, color: K.hi, stroke: 0x1b1b3a, strokeW: 8 }).setAlpha(0));
    hint.setX(cardCx);
    tw(hint, { alpha: 1, scale: 1.08, duration: 600, yoyo: true, repeat: -1, delay: (K.introSec + K.flySec) * 1000 });
    showOk = (): void => {
      this.scene.tweens.killTweensOf(hint); hint.setAlpha(0);
      const bw = 340, bh = 100, bkey = 'stunt_calcok';
      if (!this.scene.textures.exists(bkey)) {
        const g = this.scene.make.graphics({}, false);
        g.fillStyle(0xffffff, 1).fillRoundedRect(0, 0, bw, bh, 30);
        g.fillStyle(0x2f9e44, 1).fillRoundedRect(6, 6, bw - 12, bh - 12, 25);
        g.generateTexture(bkey, bw, bh); g.destroy();
      }
      const by = cy + 20 + cardH / 2 - 62;
      const img = add(this.scene.add.image(cardCx, by, bkey).setAlpha(0).setInteractive());
      img.on('pointerdown', () => this.advance());
      const label = add(makeText(this.scene, cardCx, by, this.badge ? `OK  ${this.badge}` : 'OK', { size: K.hintFont + 6, color: 0xffffff, stroke: 0x1b1b3a, strokeW: 8 }).setAlpha(0));
      tw([img, label], { alpha: 1, duration: 250 });
      tw(img, { scale: 1.06, duration: 600, yoyo: true, repeat: -1 });
    };
    let ready = false;
    this.advanceFn = (): void => {
      if (!ready || busy) return;
      if (next < beats.length) { run(beats[next++]); }
      else this.finish();
    };
    at((K.introSec + K.flySec) * 1000, () => { ready = true; if (!beats.length) showOk(); });
  }
}
