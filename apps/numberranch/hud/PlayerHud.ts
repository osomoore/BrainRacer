import Phaser from 'phaser';
import type { CameraRig } from '../../../src/camera/CameraRig';
import type { PlayerId } from '../../../src/core/types';
import { NUMBERRANCH, OP_LABEL, type RideDifficulty } from '../config';
import type { EquationState } from '../logic/equation';
import type { Viewport } from '../logic/view';
import type { Op } from '../logic/types';

export interface HudAward { id: number; points: number; seconds: number }
export interface PlayerHudModel {
  view: Viewport;
  equation: EquationState;
  capacity: number;
  tripPoints: number;
  score: number;
  tug: number | null;
  /** Direction in pane screen coordinates, in radians; shown when the corral is full. */
  townDirection: number | null;
  award: HudAward | null;
}

/** Screen-pinned, player-filtered status panel. Its container counter-rotates with the world camera. */
export class PlayerHud {
  private readonly root: Phaser.GameObjects.Container;
  private readonly slotImages: Phaser.GameObjects.Image[];
  private readonly slotNumbers: Phaser.GameObjects.Text[];
  private readonly opText: Phaser.GameObjects.Text;
  private readonly equalsText: Phaser.GameObjects.Text;
  private readonly progressText: Phaser.GameObjects.Text;
  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly tugBack: Phaser.GameObjects.Rectangle;
  private readonly tugFill: Phaser.GameObjects.Rectangle;
  private readonly townText: Phaser.GameObjects.Text;
  private readonly townArrow: Phaser.GameObjects.Text;
  private readonly awardText: Phaser.GameObjects.Text;
  private readonly capacity: Phaser.GameObjects.Text;
  private readonly subtitle: Phaser.GameObjects.Text;
  private disposed = false;

  constructor(scene: Phaser.Scene, rig: CameraRig, player: PlayerId, name: string, op: Op, difficulty: RideDifficulty, screenCamera?: Phaser.Cameras.Scene2D.Camera) {
    this.root = scene.add.container(0, 0).setDepth(1800);
    const title = this.label(scene, `${name}  ·  ${OP_LABEL[op]} · ${difficulty[0].toUpperCase()}${difficulty.slice(1)}`, 42);
    title.setOrigin(0, 0);
    this.subtitle = title;
    this.ensureProfileTexture(scene);
    this.slotImages = Array.from({ length: 3 }, () => scene.add.image(0, 0, 'nr-profile-horse-slot').setDisplaySize(108, 70));
    this.slotNumbers = Array.from({ length: 3 }, () => this.label(scene, '', 46).setOrigin(0.5));
    this.opText = this.label(scene, '', 50).setOrigin(0.5);
    this.equalsText = this.label(scene, '=', 50).setOrigin(0.5);
    this.progressText = this.label(scene, '', 40);
    this.scoreText = this.label(scene, '', 40);
    this.capacity = this.label(scene, '', 40);
    this.tugBack = scene.add.rectangle(0, 0, 520, 32, 0x273449).setOrigin(0, 0.5);
    this.tugFill = scene.add.rectangle(0, 0, 0, 20, 0x42d392).setOrigin(0, 0.5);
    this.townText = this.label(scene, 'TOWN', 46).setOrigin(0.5);
    this.townArrow = this.label(scene, '➤', 52).setOrigin(0.5);
    this.awardText = this.label(scene, '', 48).setOrigin(0.5).setColor('#ffe36e');
    this.root.add([this.subtitle, ...this.slotImages, ...this.slotNumbers, this.opText, this.equalsText, this.progressText, this.scoreText, this.capacity, this.tugBack, this.tugFill, this.townText, this.townArrow, this.awardText]);
    rig.showOnlyTo(this.root, player);
    if (screenCamera) this.root.cameraFilter |= screenCamera.id;
  }

  render(model: PlayerHudModel): void {
    const { view, equation, capacity, tripPoints, score, tug, townDirection, award } = model;
    this.root.setPosition(view.center.x, view.center.y).setRotation(-view.rotation).setScale(1 / Math.max(0.001, view.zoom));
    const left = -view.width / 2 + 28;
    const top = -view.height / 2 + 22;
    this.subtitle.setPosition(left, top);
    const a = equation.a === null ? '' : String(equation.a);
    const b = equation.b === null ? '' : String(equation.b);
    const symbol = equation.op === 'add' ? '+' : equation.op === 'subtract' ? '−' : '×';
    const slotY = top + 101;
    const startX = left + 52;
    const slotStep = 154;
    const xs = [startX, startX + slotStep * 2, startX + slotStep * 4];
    this.slotImages.forEach((image, i) => image.setPosition(xs[i], slotY));
    this.slotNumbers[0].setText(a).setPosition(xs[0], slotY);
    this.slotNumbers[1].setText(b).setPosition(xs[1], slotY);
    this.slotNumbers[2].setText('?').setPosition(xs[2], slotY);
    this.opText.setText(symbol).setPosition(startX + slotStep, slotY);
    this.equalsText.setPosition(startX + slotStep * 3, slotY);
    this.progressText.setText(`Completed equations: ${equation.banked.length} / ${capacity}`).setPosition(left, top + 132);
    this.capacity.setText(`Trip points: ${tripPoints}`).setPosition(left, top + 186);
    this.scoreText.setText(`Total score: ${score}`).setPosition(left, top + 240);

    const barX = left;
    const barY = top + 310;
    this.tugBack.setPosition(barX, barY).setVisible(tug !== null);
    this.tugFill.setPosition(barX, barY).setDisplaySize(520 * Phaser.Math.Clamp(tug ?? 0, 0, 1), 20).setVisible(tug !== null);
    this.townText.setVisible(townDirection !== null);
    this.townArrow.setVisible(townDirection !== null);
    if (townDirection !== null) {
      const cx = view.width / 2 - 175;
      const cy = view.height / 2 - 92;
      this.townText.setPosition(cx + 94, cy);
      this.townArrow.setPosition(cx - 68, cy).setRotation(townDirection);
    }
    this.awardText.setVisible(!!award && award.seconds > 0);
    if (award) this.awardText.setText(`+${award.points}`).setPosition(0, view.height / 2 - 112);
  }

  destroy(): void { if (!this.disposed) { this.disposed = true; this.root.destroy(true); } }

  private label(scene: Phaser.Scene, text: string, size: number): Phaser.GameObjects.Text {
    return scene.add.text(0, 0, text, {
      fontFamily: 'Arial, sans-serif', fontStyle: 'bold', fontSize: Math.max(NUMBERRANCH.minTextPx, size),
      color: '#fff8df', stroke: '#17334a', strokeThickness: 6, backgroundColor: '#15344ddd',
      padding: { x: 12, y: 7 },
    });
  }

  private ensureProfileTexture(scene: Phaser.Scene): void {
    const key = 'nr-profile-horse-slot';
    if (scene.textures.exists(key)) return;
    const texture = scene.textures.createCanvas(key, 160, 104);
    if (!texture) return;
    const ctx = texture.context;
    ctx.fillStyle = '#f2d29b'; ctx.strokeStyle = '#4d3022'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
    // Simple side-profile silhouette for the 2D corral cards (world sprites remain top-down).
    ctx.beginPath();
    ctx.ellipse(76, 58, 42, 22, 0, 0, Math.PI * 2);
    ctx.moveTo(102, 55); ctx.lineTo(119, 31); ctx.lineTo(135, 28); ctx.lineTo(140, 36); ctx.lineTo(125, 43); ctx.lineTo(119, 62);
    ctx.moveTo(48, 72); ctx.lineTo(45, 91); ctx.lineTo(51, 92); ctx.lineTo(59, 72);
    ctx.moveTo(93, 72); ctx.lineTo(96, 91); ctx.lineTo(102, 92); ctx.lineTo(103, 68);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3c281d'; ctx.beginPath(); ctx.arc(132, 34, 2.5, 0, Math.PI * 2); ctx.fill();
    texture.refresh();
  }
}
