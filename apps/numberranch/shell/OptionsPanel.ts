/**
 * Player-facing Options menu (docs/NUMBER_RANCH.md, decision 19): pick a rider, then that rider's
 * operation and difficulty, saved straight to their profile. Reached from the title screen (a click on
 * the OPTIONS button, or the topFace action — Y on a pad, "1"/"0" on the two keyboard layouts). Fully
 * controller-navigable on the shared OptionRow/MenuButton primitives.
 *
 * Distinct from AdminPanel (F9 / LT+RT+Start): graphics settings stay on the in-game gear, and the
 * admin panel stays grown-up-only. This panel never asks the multiplication gate.
 */
import Phaser from 'phaser';
import type { DeviceEvent } from '../../../shared/input/deviceInput';
import { listProfiles, type PlayerProfile } from '../../../shared/profiles';
import { ConfirmPrompt } from '../../../shared/ui/menu/FaceButtonBadge';
import { MenuButton } from '../../../shared/ui/menu/MenuButton';
import { OptionRow } from '../../../shared/ui/menu/OptionRow';
import { bigText, drawJoinPanelFrame, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { DIFFICULTY_LABEL, NUMBERRANCH, OP_LABEL, type RideDifficulty } from '../config';
import { loadPlayerSetup, savePlayerSetup } from '../logic/save';
import type { Op } from '../logic/types';
import { cycleDifficulty, cycleOp, cycleRiderIndex, moveOptionsRow, type OptionsRow } from './optionsLogic';

const PANEL_W = 900, PANEL_H = 700;
const COLOR = 0xffd43b;
const ROW_RIDER: OptionsRow = 0, ROW_OP: OptionsRow = 1, ROW_DIFFICULTY: OptionsRow = 2, ROW_BACK: OptionsRow = 3;

export class OptionsPanel {
  private readonly items: Phaser.GameObjects.GameObject[] = [];
  private openState = false;
  private backdrop?: Phaser.GameObjects.Rectangle;
  private profiles: readonly PlayerProfile[] = [];
  private riderIndex = 0;
  private op: Op = 'add';
  private difficulty: RideDifficulty = 'easy';
  private cursor: OptionsRow = ROW_RIDER;

  constructor(private readonly scene: Phaser.Scene, private readonly onClose: () => void) {}

  get isOpen(): boolean { return this.openState; }

  open(): void {
    if (this.openState) return;
    this.openState = true;
    this.profiles = listProfiles();
    this.riderIndex = 0;
    this.cursor = this.profiles.length ? ROW_RIDER : ROW_BACK;
    this.loadSelected();
    this.draw();
  }

  resize(): void {
    const camera = this.scene.cameras.main;
    this.backdrop?.setDisplaySize(camera.width / camera.zoom, camera.height / camera.zoom);
  }

  /** Routes every shared device event while open, regardless of which device opened it (same as AdminPanel). */
  handle(event: DeviceEvent): void {
    if (!this.openState || event.type !== 'action') return;
    const { action } = event;
    if (action === 'back') { this.close(); return; }
    if (!this.profiles.length) {
      if (action === 'confirm' || action === 'menu') this.close();
      return;
    }
    if (action === 'up') this.cursor = moveOptionsRow(this.cursor, -1);
    else if (action === 'down') this.cursor = moveOptionsRow(this.cursor, 1);
    else if (action === 'left') this.adjust(-1);
    else if (action === 'right') this.adjust(1);
    else if ((action === 'confirm' || action === 'menu') && this.cursor === ROW_BACK) { this.close(); return; }
    this.draw();
  }

  destroy(): void {
    this.items.forEach((item) => item.destroy());
    this.items.length = 0;
    this.backdrop = undefined;
    this.openState = false;
  }

  private close(): void {
    this.destroy();
    this.onClose();
  }

  private loadSelected(): void {
    const profile = this.profiles[this.riderIndex];
    if (!profile) return;
    const setup = loadPlayerSetup(profile.id);
    this.op = setup.op;
    this.difficulty = setup.difficulty;
  }

  private save(): void {
    const profile = this.profiles[this.riderIndex];
    if (!profile) return;
    savePlayerSetup(profile.id, { op: this.op, difficulty: this.difficulty });
  }

  private adjust(dir: 1 | -1): void {
    if (this.cursor === ROW_RIDER) {
      this.riderIndex = cycleRiderIndex(this.riderIndex, dir, this.profiles.length);
      this.loadSelected();
    } else if (this.cursor === ROW_OP) {
      this.op = cycleOp(this.op, dir);
      this.save();
    } else if (this.cursor === ROW_DIFFICULTY) {
      this.difficulty = cycleDifficulty(this.difficulty, dir);
      this.save();
    }
  }

  private draw(): void {
    this.items.forEach((item) => item.destroy());
    this.items.length = 0;
    const { width, height } = NUMBERRANCH;
    this.backdrop = this.track(this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.72).setInteractive()
      .on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => event.stopPropagation()));
    this.resize();

    const cx = width / 2, cy = height / 2;
    const frame = this.scene.add.graphics().setPosition(cx, cy);
    drawJoinPanelFrame(frame, PANEL_W, PANEL_H, COLOR, true, false);
    this.track(frame);
    const top = cy - PANEL_H / 2;
    this.track(bigText(this.scene, cx, top + 70, 'OPTIONS', 72, MENU.yellow, { font: FONT_HEAD, stroke: 12 }));

    if (!this.profiles.length) {
      this.track(bigText(this.scene, cx, cy - 30, 'Join a rider first, then come', 44, '#ffffff', { wrap: PANEL_W - 100 }));
      this.track(bigText(this.scene, cx, cy + 30, 'back to set their math.', 44, '#ffffff', { wrap: PANEL_W - 100 }));
      this.backButton(cx, top + PANEL_H - 100, true);
      return;
    }

    const opts = { width: PANEL_W - 140, valueX: 60, arrowSpan: 260, height: 86, fontSize: 48 };
    const rider = new OptionRow(this.scene, cx, top + 220, 'Rider', opts);
    rider.setValue(this.profiles[this.riderIndex].name).setSelected(this.cursor === ROW_RIDER, COLOR);
    rider.makeTappable((zone) => { this.cursor = ROW_RIDER; if (zone !== 'body') this.adjust(zone === 'left' ? -1 : 1); this.draw(); });
    this.track(rider);

    const op = new OptionRow(this.scene, cx, top + 350, 'Practicing', opts);
    op.setValue(OP_LABEL[this.op]).setSelected(this.cursor === ROW_OP, COLOR);
    op.makeTappable((zone) => { this.cursor = ROW_OP; if (zone !== 'body') this.adjust(zone === 'left' ? -1 : 1); this.draw(); });
    this.track(op);

    const difficulty = new OptionRow(this.scene, cx, top + 480, 'Difficulty', opts);
    difficulty.setValue(DIFFICULTY_LABEL[this.difficulty]).setSelected(this.cursor === ROW_DIFFICULTY, COLOR);
    difficulty.makeTappable((zone) => { this.cursor = ROW_DIFFICULTY; if (zone !== 'body') this.adjust(zone === 'left' ? -1 : 1); this.draw(); });
    this.track(difficulty);

    this.backButton(cx, top + 610, false);
    const prompt = new ConfirmPrompt(this.scene, cx, top + PANEL_H - 40, '= back when done', 38);
    this.track(prompt);
  }

  private backButton(x: number, y: number, onlyChoice: boolean): void {
    const back = new MenuButton(this.scene, x, y, 300, 86, 'BACK', COLOR, 44);
    back.setSelected(onlyChoice || this.cursor === ROW_BACK, COLOR);
    const zone = this.scene.add.zone(0, 0, back.w + 20, 110).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => { back.pulse(); this.close(); });
    back.add(zone);
    this.track(back);
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.items.push(obj);
    return obj;
  }
}
