/**
 * Per-pane HUD: equation bar (top), answer controls (bottom: tens/ones dials with ▲▼, or + / − choice), GO button,
 * panel progress and stars. Lives in the pane's HUD region (see Pane); every control works by tap and by pad/keys.
 */
import Phaser from 'phaser';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { Button } from '../../workshop/ui/Button';
import { COLORS, makeText } from '../../workshop/ui/style';
import { STUNT_HUD } from '../config';
import type { Answer, EntryAction, NumberEntry, Op, Panel, Place } from '../core/types';
import { equationParts } from '../play/flow';

export interface AnswerHudHandlers {
  /** A digit arrow was tapped: select that place, then move it up/down. */
  onDigit(place: Place, action: 'up' | 'down'): void;
  onOperator(op: Op): void;
  onGo(): void;
  onMenu(): void;
}

interface Dial { place: Place; box: Phaser.GameObjects.Image; digit: Phaser.GameObjects.Text; up: Button; down: Button; label: Phaser.GameObjects.Text }

const MINUS = '−';

/** Badge text for the confirm button on this device (null on touch). */
export function goBadge(device: DeviceId): string | null {
  if (device.kind === 'pad') return 'A';
  if (device.kind === 'kb') return device.layout === 1 ? 'Space' : 'Enter';
  return null;
}

export class AnswerHud {
  private readonly root: Phaser.GameObjects.Container;
  private readonly eq: Phaser.GameObjects.Text[] = [];
  private readonly unknownBox: Phaser.GameObjects.Image;
  private dials: Dial[] = [];
  private ops: { op: Op; button: Button }[] = [];
  private readonly go: Button;
  private readonly progress: Phaser.GameObjects.Text;
  private readonly stars: Phaser.GameObjects.Text;
  private controls: Phaser.GameObjects.GameObject[] = [];
  private panel: Panel | null = null;
  /** Half-width panes (split screen) use smaller controls. */
  private readonly L: { dialW: number; dialH: number; dialGap: number; arrowW: number; arrowH: number; goW: number; opW: number; digitFont: number };

  /** `x0,y0` = top-left of this HUD's region in world space; `w,h` = pane size. */
  constructor(private readonly scene: Phaser.Scene, x0: number, y0: number, private readonly w: number, private readonly h: number,
    device: DeviceId, private readonly handlers: AnswerHudHandlers) {
    this.root = scene.add.container(x0, y0);
    const compact = w < STUNT_HUD.compactBelow;
    this.L = compact ? STUNT_HUD.compact : STUNT_HUD;
    const bar = scene.add.rectangle(w / 2, STUNT_HUD.topBarH / 2, w, STUNT_HUD.topBarH, STUNT_HUD.barColor, STUNT_HUD.barAlpha);
    const bottom = scene.add.rectangle(w / 2, h - STUNT_HUD.bottomBarH / 2, w, STUNT_HUD.bottomBarH, STUNT_HUD.barColor, STUNT_HUD.barAlpha);
    this.root.add([bar, bottom]);
    this.unknownBox = scene.add.image(0, 0, boxTexture(scene, STUNT_HUD.eqBoxW, STUNT_HUD.eqBoxH, STUNT_HUD.unknownColor));
    this.root.add(this.unknownBox);
    for (let i = 0; i < 5; i++) {
      const t = makeText(scene, 0, STUNT_HUD.topBarH / 2, '', { size: STUNT_HUD.eqFont, color: 0xffffff, stroke: 8 });
      this.eq.push(t);
      this.root.add(t);
    }
    this.progress = makeText(scene, w - 24, STUNT_HUD.topBarH / 2, '', { size: STUNT_HUD.smallFont, color: 0xffffff, stroke: 6 }).setOrigin(1, 0.5);
    this.stars = makeText(scene, 24, STUNT_HUD.topBarH / 2, '', { size: STUNT_HUD.smallFont, color: 0xffd43b, stroke: 6 }).setOrigin(0, 0.5);
    this.root.add([this.progress, this.stars]);
    this.go = new Button(scene, { x: w - this.L.goW / 2 - 30, y: h - STUNT_HUD.bottomBarH / 2, w: this.L.goW, h: STUNT_HUD.goH,
      label: 'GO!', fontSize: 64, color: STUNT_HUD.goColor, badge: goBadge(device), onClick: () => handlers.onGo() });
    const menu = new Button(scene, { x: 30 + STUNT_HUD.menuW / 2, y: h - STUNT_HUD.bottomBarH / 2, w: STUNT_HUD.menuW, h: STUNT_HUD.menuH,
      label: '☰', fontSize: 48, onClick: () => handlers.onMenu() });
    this.root.add([this.go, menu]);
  }

  /** Rebuild controls for a new panel. */
  setPanel(panel: Panel, index: number, total: number): void {
    this.panel = panel;
    this.progress.setText(`${index + 1} / ${total}`);
    for (const c of this.controls) c.destroy();
    this.controls = [];
    this.dials = [];
    this.ops = [];
    const cy = this.h - STUNT_HUD.bottomBarH / 2;
    const L = this.L;
    // Controls sit centered between the menu button (left) and GO (right).
    const left = 30 + STUNT_HUD.menuW, right = this.w - 30 - L.goW;
    const mid = (left + right) / 2;
    if (panel.problem.ask === 'operator') {
      (['+', '-'] as Op[]).forEach((op, i) => {
        const button = new Button(this.scene, { x: mid + (i - 0.5) * (L.opW + 30), y: cy, w: L.opW, h: L.opW,
          label: op === '+' ? '+' : MINUS, fontSize: 96, onClick: () => this.handlers.onOperator(op) });
        this.ops.push({ op, button });
        this.root.add(button);
        this.controls.push(button);
      });
    } else {
      const places: Place[] = panel.problem.max >= 10 ? [1, 0] : [0];
      places.forEach((place, i) => {
        // Each dial = digit box + arrow column; the pair is centered as a group.
        const unit = L.dialW + L.arrowW + 10;
        const x = mid - (L.arrowW + 10) / 2 + (i - (places.length - 1) / 2) * Math.max(L.dialGap, unit + 24);
        const box = this.scene.add.image(x, cy, boxTexture(this.scene, L.dialW, L.dialH, 0xffffff));
        const digit = makeText(this.scene, x, cy, '0', { size: L.digitFont, color: COLORS.ink });
        const label = makeText(this.scene, x, cy + L.dialH / 2 + 26, place === 1 ? '10s' : '1s', { size: 40, color: 0xffffff, stroke: 6 });
        const arrowX = x + L.dialW / 2 + L.arrowW / 2 + 10;
        const up = new Button(this.scene, { x: arrowX, y: cy - L.arrowH / 2 - 6, w: L.arrowW, h: L.arrowH,
          label: '▲', fontSize: 48, onClick: () => this.handlers.onDigit(place, 'up') });
        const down = new Button(this.scene, { x: arrowX, y: cy + L.arrowH / 2 + 6, w: L.arrowW, h: L.arrowH,
          label: '▼', fontSize: 48, onClick: () => this.handlers.onDigit(place, 'down') });
        this.root.add([box, digit, label, up, down]);
        this.controls.push(box, digit, label, up, down);
        this.dials.push({ place, box, digit, up, down, label });
      });
    }
  }

  /** Show the live answer. */
  setAnswer(answer: Answer, entry: NumberEntry | null): void {
    if (!this.panel) return;
    const parts = equationParts(this.panel);
    const live = answer.kind === 'operator' ? (answer.op === '+' ? '+' : MINUS) : String(answer.value);
    const tokens = [parts.start, parts.op, parts.operand, '=', parts.result];
    const unknownAt = parts.unknown === 'op' ? 1 : parts.unknown === 'operand' ? 2 : 4;
    tokens[unknownAt] = live;
    // Lay the tokens out centered with fixed gaps.
    const gap = 24;
    const widths = this.eq.map((t, i) => { t.setText(tokens[i]); return Math.max(t.width, i === unknownAt ? STUNT_HUD.eqBoxW : 0); });
    let x = this.w / 2 - (widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)) / 2;
    this.eq.forEach((t, i) => {
      t.setPosition(x + widths[i] / 2, STUNT_HUD.topBarH / 2).setColor(i === unknownAt ? '#1b1b3a' : '#ffffff');
      if (i === unknownAt) this.unknownBox.setPosition(x + widths[i] / 2, STUNT_HUD.topBarH / 2);
      x += widths[i] + gap;
    });
    for (const d of this.dials) {
      d.digit.setText(String(entry ? entry.digits[d.place] : 0));
      const on = !!entry && entry.places > 1 && entry.place === d.place;
      d.box.setTint(on ? STUNT_HUD.selectTint : 0xffffff);
      d.box.setScale(on ? 1.06 : 1);
    }
    for (const o of this.ops) o.button.setFocused(answer.kind === 'operator' && answer.op === o.op);
  }

  setStars(n: number): void { this.stars.setText(`★ ${n}`); }

  /** Controls are disabled while the car runs. */
  setEnabled(on: boolean): void {
    this.go.setEnabled(on);
    for (const d of this.dials) { d.up.setEnabled(on); d.down.setEnabled(on); }
    for (const o of this.ops) o.button.setEnabled(on);
  }

  /** Visual feedback for a key/pad action on the dials. */
  flash(action: EntryAction | 'go'): void {
    if (action === 'go') { this.go.pulse(); return; }
    const d = this.dials.find((x) => x.box.scale > 1) ?? this.dials[this.dials.length - 1];
    if (!d) return;
    if (action === 'up') d.up.pulse();
    if (action === 'down') d.down.pulse();
  }

  destroy(): void { this.root.destroy(); }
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
