/**
 * One joined rider's panel on the title screen, rebuilt on Brain Racer's shared join primitives
 * (docs/NUMBER_RANCH.md, decision 18): the same frame art (drawJoinPanelFrame), the same ready/lock
 * look and confirm prompts (ConfirmPrompt/FaceButtonBadge), and the same row look (OptionRow) for the
 * one thing a player changes here — which rider they are. Operation and difficulty show read-only
 * (decision 19): they now live in the Options menu, keyed to the rider's profile.
 *
 * Render-only: TitleScene holds all join/cycle/lock state and calls render() after every change,
 * same split as shared/ui/menu/JoinPanel.ts.
 */
import Phaser from 'phaser';
import type { DeviceId } from '../../../shared/input/deviceInput';
import { ConfirmPrompt, type ControllerFamily } from '../../../shared/ui/menu/FaceButtonBadge';
import { OptionRow } from '../../../shared/ui/menu/OptionRow';
import { bigText, drawJoinPanelFrame, FONT_HEAD, MENU } from '../../../shared/ui/menu/style';
import { DIFFICULTY_LABEL, OP_LABEL, type RideDifficulty } from '../config';
import type { Op } from '../logic/types';

export const PANEL_W = 700;
export const PANEL_H = 680;
const SLOT_COLORS: readonly number[] = [0xffd43b, 0x4dabf7];

export interface RiderPanelView {
  device: DeviceId;
  riderName: string;
  op: Op;
  difficulty: RideDifficulty;
  ready: boolean;
  /** Only set for a gamepad device, for the confirm-prompt badge. */
  family?: ControllerFamily;
}

function deviceLabel(device: DeviceId): string {
  if (device.kind === 'pad') return `Controller ${device.index + 1}`;
  if (device.kind === 'kb') return `Keyboard ${device.layout}`;
  return 'Touch';
}

/** "Press confirm to join" when empty; the rider row plus read-only op/difficulty when joined; a
 *  locked READY look when ready. */
export class RiderPanel extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly deviceText: Phaser.GameObjects.Text;
  private readonly riderRow: OptionRow;
  private readonly opText: Phaser.GameObjects.Text;
  private readonly difficultyText: Phaser.GameObjects.Text;
  private readonly emptyGroup: Phaser.GameObjects.Container;
  private readonly joinedGroup: Phaser.GameObjects.Container;
  private readonly readyBanner: Phaser.GameObjects.Container;
  private readonly askBanner: Phaser.GameObjects.Container;
  private readonly askText: Phaser.GameObjects.Text;
  private readonly askPrompt: ConfirmPrompt;
  private readonly joinPrompt: ConfirmPrompt;
  private color: number;
  private joined = false;
  private ready = false;

  constructor(scene: Phaser.Scene, slot: number) {
    super(scene);
    this.color = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
    this.bg = scene.add.graphics();
    const top = -PANEL_H / 2;
    this.title = bigText(scene, 0, top + 60, `PLAYER ${slot + 1}`, 52, '#ffffff', { font: FONT_HEAD, stroke: 10 });

    // empty
    this.joinPrompt = new ConfirmPrompt(scene, 0, 10, 'to join', 40);
    this.emptyGroup = scene.add.container(0, 0, [this.joinPrompt]);
    scene.tweens.add({ targets: this.joinPrompt, alpha: { from: 0.7, to: 1 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // joined
    this.deviceText = bigText(scene, 0, top + 120, '', 36, MENU.dim);
    this.riderRow = new OptionRow(scene, 0, top + 250, 'Rider', { width: PANEL_W - 60, valueX: 0, arrowSpan: 190, height: 70, fontSize: 44 });
    this.opText = bigText(scene, 0, top + 380, '', 38, MENU.dim, { bold: false, shadow: false, stroke: 4 });
    this.difficultyText = bigText(scene, 0, top + 440, '', 38, MENU.dim, { bold: false, shadow: false, stroke: 4 });
    const askY = top + PANEL_H - 70;
    this.askText = bigText(scene, 0, askY, '', 38, '#ffffff');
    this.askPrompt = new ConfirmPrompt(scene, 0, askY, '= ready', 38);
    this.askBanner = scene.add.container(0, 0, [this.askPrompt, this.askText]);
    const back = scene.add.graphics();
    back.fillStyle(0x0b3a22, 0.92).fillRoundedRect(-205, -70, 410, 140, 28);
    back.lineStyle(8, this.color, 1).strokeRoundedRect(-205, -70, 410, 140, 28);
    const tick = bigText(scene, 0, -22, 'READY!', 60, '#ffd43b', { font: FONT_HEAD, stroke: 10 });
    const unready = bigText(scene, 0, 26, 'B = change', 36, MENU.white, { bold: false, shadow: false, stroke: 4 });
    this.readyBanner = scene.add.container(0, askY, [back, tick, unready]);
    scene.tweens.add({ targets: tick, scale: { from: 1, to: 1.1 }, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.joinedGroup = scene.add.container(0, 0, [this.deviceText, this.riderRow, this.opText, this.difficultyText, this.askBanner, this.readyBanner]);
    this.add([this.bg, this.title, this.emptyGroup, this.joinedGroup]);
    this.draw();
    this.render(null);
    scene.add.existing(this);
  }

  /** Recolors and relabels the panel for its new slot (slot order can change as players leave). */
  setSlot(slot: number): void {
    this.color = SLOT_COLORS[slot] ?? SLOT_COLORS[0];
    this.title.setText(`PLAYER ${slot + 1}`);
    this.draw();
  }

  private draw(): void {
    drawJoinPanelFrame(this.bg, PANEL_W, PANEL_H, this.color, this.joined, this.ready);
  }

  /** Draws the panel from a view (null = empty panel, waiting for a device to join). */
  render(view: RiderPanelView | null): void {
    this.joined = !!view;
    this.ready = !!view?.ready;
    this.emptyGroup.setVisible(!view);
    this.joinedGroup.setVisible(!!view);
    this.draw();
    if (!view) return;
    this.deviceText.setText(deviceLabel(view.device));
    this.riderRow.setValue(view.riderName);
    this.riderRow.setSelected(!view.ready, this.color);
    this.opText.setText(`Practicing: ${OP_LABEL[view.op]}`);
    this.difficultyText.setText(`Difficulty: ${DIFFICULTY_LABEL[view.difficulty]}`);
    const pad = view.device.kind === 'pad';
    this.askBanner.setVisible(!view.ready && view.device.kind !== 'touch');
    this.readyBanner.setVisible(view.ready);
    this.askPrompt.setVisible(pad);
    this.askText.setVisible(!pad).setText(view.device.kind === 'kb' && view.device.layout === 2 ? 'Enter = ready' : 'Space = ready');
    if (pad && view.family) { this.askPrompt.setFamily(view.family); this.joinPrompt.setFamily(view.family); }
  }

  override destroy(fromScene?: boolean): void {
    super.destroy(fromScene);
  }
}
