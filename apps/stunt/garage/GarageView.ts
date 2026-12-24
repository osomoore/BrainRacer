/**
 * Garage: pick the vehicle (locked ones greyed with a lock and how to earn them) and equip unlocked parts, with a live
 * preview of the stunt car. Pane-sized (works in 1920x1080 and 960x1080), pad / keyboard actions and touch taps.
 *
 *   const g = new GarageView(scene, { x: hudX, y: hudY, w, h }, save, { onChange: (s) => ..., onClose: () => ... });
 *   g.action('left'); g.destroy();
 *
 * `rect.x/y` is the top-left of the pane's HUD space (the HUD camera's scroll, like Pane's `hudX/hudY`): everything,
 * the car included, is drawn there so only the pane's HUD camera sees it. Left/right applies at once (live preview).
 */
import Phaser from 'phaser';
import type { DeviceAction, DeviceId } from '../../../shared/input/deviceInput';
import type { PromptChip } from '../../workshop/ui/input';
import { actionBadge } from '../hud/badges';
import { Button } from '../../workshop/ui/Button';
import { circleTexture, COLORS, makeText } from '../../workshop/ui/style';
import { createStuntCar } from '../art/car';
import { STUNT, STUNT_CAR, STUNT_GARAGE as G } from '../config';
import type { StuntCar } from '../core/runtime';
import type { StuntPlayerSave } from '../core/types';
import { carModel } from '../logic/save';
import {
  ASPECT_LABEL, aspectOptions, clampState, garageAspects, garagePick, garageStep, initialGarageState, label, vehicleTiles,
  type GarageAction, type GarageRow, type GarageState,
} from './logic';

export interface GarageRect { x: number; y: number; w: number; h: number }
export interface GarageOptions {
  /** Called with the new save whenever the player changes the vehicle or a part. */
  onChange(save: StuntPlayerSave): void;
  /** Done / back. */
  onClose(): void;
  /** Device in use, for prompt badges (none = no badges). */
  device?: DeviceId;
  /** Optional click / select sound hook. */
  sfx?(name: 'click' | 'select'): void;
  /** Depth of the panel background (default 100); everything else sits above it. */
  depth?: number;
}

const PAINT_COLOR: Readonly<Record<string, number>> = {
  'paint.blue': 0x2f8cff, 'paint.yellow': 0xffd21f, 'paint.red': 0xee3b3b, 'paint.green': 0x35c24a, 'paint.black': 0x3a3d4c,
};
const RAINBOW = [0xa45cf0, 0x3a8eff, 0x42ca69, 0xffd21f, 0xff922c, 0xff4b4b];
const GREY = 0xc9ced8, MINT = 0xbdf2c4;

function lockTexture(scene: Phaser.Scene): string {
  const key = 'stunt_garage_lock';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.lineStyle(9, 0x1b1b3a, 1).beginPath().arc(30, 28, 15, Math.PI, 0, false).strokePath();
  g.fillStyle(0xffd23f, 1).fillRoundedRect(6, 30, 48, 38, 8);
  g.lineStyle(5, 0x1b1b3a, 1).strokeRoundedRect(6, 30, 48, 38, 8);
  g.fillStyle(0x1b1b3a, 1).fillCircle(30, 46, 6).fillRect(28, 48, 4, 12);
  g.generateTexture(key, 60, 72);
  g.destroy();
  return key;
}

function rainbowTexture(scene: Phaser.Scene, d: number): string {
  const key = `stunt_garage_rainbow_${d}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  const n = RAINBOW.length, r = d / 2 - 3;
  for (let i = 0; i < n; i++) {
    g.fillStyle(RAINBOW[i], 1).beginPath().moveTo(d / 2, d / 2).arc(d / 2, d / 2, r, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2).closePath().fillPath();
  }
  g.lineStyle(5, 0x1b1b3a, 1).strokeCircle(d / 2, d / 2, r);
  g.generateTexture(key, d, d);
  g.destroy();
  return key;
}

export class GarageView {
  private save: StuntPlayerSave;
  private st: GarageState;
  private readonly bgObjs: Phaser.GameObjects.GameObject[] = [];
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private readonly car: StuntCar;
  private readonly baseDepth: number;
  private readonly previewK: number;
  private readonly carPos: { x: number; y: number };
  private dead = false;
  private itemFirst = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly rect: GarageRect, save: StuntPlayerSave, private readonly o: GarageOptions) {
    this.save = save;
    this.st = initialGarageState(save);
    this.baseDepth = o.depth ?? 100;
    const { x, y, w, h } = rect;
    const d = this.baseDepth;
    const add = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.bgObjs.push(g); return g; };
    add(scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0x14213d, 0.96).setDepth(d));
    add(makeText(scene, x + w / 2, y + h * G.titleY, 'Garage', { size: 72, color: 0xffd43b, stroke: 0x1b1b3a }).setDepth(d + 1));
    // Sky window with a ground strip; the wheels sit exactly on the strip's top edge.
    const skyTop = y + h * 0.125, groundY = y + h * G.groundY;
    add(scene.add.rectangle(x + w / 2, (skyTop + groundY) / 2, w - 48, groundY - skyTop, 0x8fd3ff).setDepth(d + 1).setStrokeStyle(6, 0x1b1b3a));
    add(scene.add.rectangle(x + w / 2, groundY + 18, w - 48, 36, 0x6b8f3a).setDepth(d + 1).setStrokeStyle(6, 0x1b1b3a));
    add(scene.add.rectangle(x + w / 2, groundY + 3, w - 54, 6, 0x3f5d22).setDepth(d + 2));
    this.carPos = { x: x + w / 2, y: groundY };
    const ws = STUNT_CAR.worldScale;
    this.previewK = Math.min(G.previewMaxScale, (w * G.previewMaxW) / (400 * ws), (groundY - skyTop - 16) / (300 * ws), (h * G.previewMaxH) / (300 * ws));
    this.car = createStuntCar(scene, { model: carModel(save), fitHeight: STUNT.carFitUnits * STUNT.unitPx, depth: d + 5 });
    this.car.park(this.carPos.x, this.carPos.y);
    this.car.root.setScale(this.previewK);
    this.render();
  }

  /** The save as currently edited. */
  get current(): StuntPlayerSave { return this.save; }

  /** Replace the save from outside (e.g. after a track finished). */
  setSave(save: StuntPlayerSave): void {
    this.save = save;
    this.st = clampState(save, this.st);
    this.car.setModel(carModel(save));
    this.render();
  }

  action(a: GarageAction): void {
    if (this.dead) return;
    this.apply(garageStep(this.save, this.st, a), a === 'confirm' || a === 'back' ? 'click' : 'select');
  }

  private badge(a: DeviceAction): PromptChip | null { return this.o.device ? actionBadge(this.o.device, a) : null; }

  private pick(row: GarageRow, index: number): void { this.apply(garagePick(this.save, this.st, row, index), 'click'); }

  private apply(r: { save: StuntPlayerSave; state: GarageState; close: boolean }, sound: 'click' | 'select'): void {
    if (r.close) { this.o.sfx?.('click'); this.o.onClose(); return; }
    const changed = r.save !== this.save;
    const bodyChanged = r.save.vehicle !== this.save.vehicle;
    this.save = r.save;
    this.st = r.state;
    if (changed) {
      this.car.setModel(carModel(this.save));
      this.pop(bodyChanged);
      this.o.onChange(this.save);
    }
    this.o.sfx?.(sound);
    this.render();
  }

  /** A little hop so a change reads as "the car just got it". */
  private pop(big: boolean): void {
    const root = this.car.root;
    this.scene.tweens.killTweensOf(root);
    root.setScale(this.previewK);
    this.scene.tweens.add({ targets: root, scaleX: this.previewK * (big ? 0.86 : 1.06), scaleY: this.previewK * (big ? 1.12 : 0.94), duration: 110, yoyo: true, ease: 'Quad.easeOut', onComplete: () => root.setScale(this.previewK) });
  }

  // ------------------------------------------------------------------ drawing

  private render(): void {
    for (const g of this.dyn) g.destroy();
    this.dyn = [];
    const { x, y, w, h } = this.rect;
    const d = this.baseDepth + 10;
    const keep = <T extends Phaser.GameObjects.GameObject>(g: T): T => { this.dyn.push(g); return g; };
    const cx = x + w / 2;
    const gap = G.tileGap;
    // vehicles
    const tiles = vehicleTiles(this.save);
    const vw = Math.min(G.vehicleW, Math.floor((w - 40 - gap * (tiles.length - 1)) / tiles.length));
    const vRowW = tiles.length * vw + (tiles.length - 1) * gap;
    const vy = y + h * G.vehicleY;
    tiles.forEach((t, i) => {
      const bx = cx - vRowW / 2 + vw / 2 + i * (vw + gap);
      const selected = t.id === this.save.vehicle;
      const lock = t.owned ? undefined : this.lockIcon(vw);
      const b = new Button(this.scene, {
        x: bx, y: vy, w: vw, h: G.tileH, label: t.label, fontSize: 46, color: t.owned ? (selected ? MINT : COLORS.paper) : GREY,
        textColor: t.owned ? COLORS.ink : 0x6b7280, icon: lock, onClick: () => this.pick('vehicle', i),
      });
      b.setDepth(d).setFocused(this.st.row === 'vehicle' && this.st.vehicle === i);
      if (!t.owned) b.setAlpha(0.92);
      keep(b);
    });
    const aspects = garageAspects(this.save);
    if (aspects.length) {
      // aspect selector: < Paint >
      const ay = y + h * G.aspectY;
      const aspect = aspects[this.st.aspect];
      const arrowW = 120;
      keep(new Button(this.scene, { x: cx - 210 - arrowW / 2 - gap, y: ay, w: arrowW, h: G.tileH, label: '<', fontSize: 72, badge: this.badge('left'), onClick: () => this.pick('aspect', this.st.aspect - 1) }).setDepth(d).setEnabled(this.st.aspect > 0));
      keep(new Button(this.scene, { x: cx, y: ay, w: 420, h: G.tileH, label: ASPECT_LABEL[aspect] ?? aspect, fontSize: 56, color: 0xfff1a8, onClick: () => this.pick('aspect', (this.st.aspect + 1) % aspects.length) }).setDepth(d).setFocused(this.st.row === 'aspect'));
      keep(new Button(this.scene, { x: cx + 210 + arrowW / 2 + gap, y: ay, w: arrowW, h: G.tileH, label: '>', fontSize: 72, badge: this.badge('right'), onClick: () => this.pick('aspect', this.st.aspect + 1) }).setDepth(d).setEnabled(this.st.aspect < aspects.length - 1));
      this.renderItems(aspect, y + h * G.itemY, d, keep);
    }
    keep(this.caption(cx, y + h * G.captionY, w, d));
    keep(new Button(this.scene, { x: cx, y: y + h * G.doneY, w: 320, h: G.tileH, label: 'Done', fontSize: 56, color: 0x5bd16a, badge: this.badge('confirm'), onClick: () => { this.o.sfx?.('click'); this.o.onClose(); } }).setDepth(d));
  }

  private lockIcon(tileW: number): Phaser.GameObjects.Image {
    return this.scene.add.image(tileW / 2 - 30, -G.tileH / 2 + 34, lockTexture(this.scene)).setScale(0.62);
  }

  private renderItems(aspect: string, iy: number, d: number, keep: <T extends Phaser.GameObjects.GameObject>(g: T) => T): void {
    const { x, w } = this.rect;
    const cx = x + w / 2, gap = G.tileGap;
    const opts = aspectOptions(this.save, aspect);
    const maxVisible = Math.max(1, Math.floor((w - 100 + gap) / (G.itemW + gap)));
    const n = Math.min(opts.length, maxVisible);
    this.itemFirst = Math.min(Math.max(this.itemFirst, this.st.item - n + 1), this.st.item);
    this.itemFirst = Math.max(0, Math.min(this.itemFirst, opts.length - n));
    const rowW = n * G.itemW + (n - 1) * gap;
    for (let k = 0; k < n; k++) {
      const i = this.itemFirst + k;
      const id = opts[i];
      const bx = cx - rowW / 2 + G.itemW / 2 + k * (G.itemW + gap);
      const selected = this.save.car[aspect] === id;
      const paint = aspect === 'paint';
      const icon = paint ? this.swatch(id) : undefined;
      const b = new Button(this.scene, {
        x: bx, y: iy, w: G.itemW, h: G.tileH, label: paint ? undefined : label(id), fontSize: 44, color: selected ? MINT : COLORS.paper,
        icon, onClick: () => this.pick('item', i),
      });
      b.setDepth(d).setFocused(this.st.row === 'item' && this.st.item === i);
      keep(b);
    }
    if (this.itemFirst > 0) keep(makeText(this.scene, cx - rowW / 2 - 28, iy, '<', { size: 56, color: 0xffd43b, stroke: 0x1b1b3a }).setDepth(d));
    if (this.itemFirst + n < opts.length) keep(makeText(this.scene, cx + rowW / 2 + 28, iy, '>', { size: 56, color: 0xffd43b, stroke: 0x1b1b3a }).setDepth(d));
  }

  private swatch(id: string): Phaser.GameObjects.Image {
    const dia = 76;
    const key = id === 'paint.rainbow' ? rainbowTexture(this.scene, dia) : circleTexture(this.scene, dia, PAINT_COLOR[id] ?? 0xffffff);
    return this.scene.add.image(0, 0, key);
  }

  /** One line under the rows: the cursor's name, or how to unlock a locked vehicle. */
  private caption(cx: number, cy: number, w: number, d: number): Phaser.GameObjects.Text {
    const tiles = vehicleTiles(this.save);
    const aspects = garageAspects(this.save);
    let s = '';
    if (this.st.row === 'vehicle') { const t = tiles[this.st.vehicle]; s = t.owned ? t.label : t.hint; }
    else if (this.st.row === 'aspect') s = '';
    else { const id = aspectOptions(this.save, aspects[this.st.aspect])[this.st.item]; s = id ? label(id) : ''; }
    if (this.st.row === 'item' && aspects[this.st.aspect] === 'paint') s = `${s} paint`;
    return makeText(this.scene, cx, cy, s, { size: 48, color: 0xffffff, stroke: 0x1b1b3a, wrap: w - 60 }).setDepth(d);
  }

  destroy(): void {
    if (this.dead) return;
    this.dead = true;
    for (const g of this.dyn) g.destroy();
    for (const g of this.bgObjs) g.destroy();
    this.dyn = [];
    this.car.destroy();
  }
}

