/**
 * Slider: a baked track + knob the player (well, admin) drags to pick a value in [min, max]. Position = CENTER
 * of the track, matching Button's convention. Works with touch and mouse: a generous invisible drag zone covers
 * the whole track plus the knob, and dragging is tracked via raw pointer events (not Phaser's drag plugin) so a
 * press that starts on the knob or anywhere on the track both work the same way.
 *
 *   const s = new Slider(scene, { x, y, w: 420, min: 10, max: 160, value: 50, label: 'Element count',
 *     onChange: (v) => ... });
 *   s.setValue(80);  // reposition the knob without firing onChange (e.g. external reset)
 */
import Phaser from 'phaser';
import { COLORS, circleTexture, makeText, roundedTexture } from './style';

export interface SliderOpts {
  x: number; y: number; w: number;
  min: number; max: number; value: number;
  label: string;
  onChange: (value: number) => void;
  /** Text shown next to the label (default: rounded integer). */
  format?: (value: number) => string;
}

const TRACK_H = 10;
const KNOB_D = 36;
/** Generous drag hit area beyond the visible track/knob, for a finger rather than a mouse pointer. */
const HIT_PAD = 24;

export class Slider extends Phaser.GameObjects.Container {
  readonly w: number;
  private readonly min: number;
  private readonly max: number;
  private value: number;
  private readonly onChange: (value: number) => void;
  private readonly format: (value: number) => string;
  private readonly knob: Phaser.GameObjects.Image;
  private readonly valueText: Phaser.GameObjects.Text;
  private readonly zone: Phaser.GameObjects.Zone;
  private dragging = false;
  private readonly onPointerMove: (p: Phaser.Input.Pointer) => void;
  private readonly onPointerUp: () => void;

  constructor(scene: Phaser.Scene, o: SliderOpts) {
    super(scene, o.x, o.y);
    this.w = o.w;
    this.min = o.min;
    this.max = o.max;
    this.value = Phaser.Math.Clamp(o.value, o.min, o.max);
    this.onChange = o.onChange;
    this.format = o.format ?? ((v) => String(Math.round(v)));

    const track = scene.add.image(0, 0, roundedTexture(scene, o.w, TRACK_H, COLORS.paper, { strokeW: 4 }));
    this.knob = scene.add.image(0, 0, circleTexture(scene, KNOB_D, COLORS.yellow));
    const labelText = makeText(scene, -o.w / 2, -34, o.label, { size: 30, color: COLORS.ink, origin: [0, 0.5], small: true });
    this.valueText = makeText(scene, o.w / 2, -34, this.format(this.value), { size: 30, color: COLORS.ink, origin: [1, 0.5], small: true });
    this.add([track, this.knob, labelText, this.valueText]);
    this.positionKnob();

    this.zone = scene.add.zone(0, 0, o.w + KNOB_D + HIT_PAD, KNOB_D + HIT_PAD).setInteractive({ useHandCursor: true });
    this.add(this.zone);

    const applyFromPointer = (p: Phaser.Input.Pointer): void => {
      const local = new Phaser.Math.Vector2();
      this.getWorldTransformMatrix().applyInverse(p.x, p.y, local);
      this.setValueFromLocalX(local.x);
    };
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => { this.dragging = true; applyFromPointer(p); });
    this.onPointerMove = (p: Phaser.Input.Pointer) => { if (this.dragging) applyFromPointer(p); };
    this.onPointerUp = () => { this.dragging = false; };
    scene.input.on('pointermove', this.onPointerMove);
    scene.input.on('pointerup', this.onPointerUp);
    scene.input.on('pointerupoutside', this.onPointerUp);

    scene.add.existing(this);
  }

  private positionKnob(): void {
    const t = (this.value - this.min) / (this.max - this.min);
    this.knob.setX(-this.w / 2 + t * this.w);
  }

  private setValueFromLocalX(localX: number): void {
    const half = this.w / 2;
    const x = Phaser.Math.Clamp(localX, -half, half);
    const t = (x + half) / this.w;
    this.value = this.min + t * (this.max - this.min);
    this.positionKnob();
    this.valueText.setText(this.format(this.value));
    this.onChange(this.value);
  }

  /** Repositions the knob to `v` without firing onChange. */
  setValue(v: number): this {
    this.value = Phaser.Math.Clamp(v, this.min, this.max);
    this.positionKnob();
    this.valueText.setText(this.format(this.value));
    return this;
  }

  override destroy(fromScene?: boolean): void {
    this.scene?.input?.off('pointermove', this.onPointerMove);
    this.scene?.input?.off('pointerup', this.onPointerUp);
    this.scene?.input?.off('pointerupoutside', this.onPointerUp);
    super.destroy(fromScene);
  }
}
