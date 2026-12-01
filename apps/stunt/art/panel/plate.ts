/** A math label: nine-slice plate + big outlined number (+ optional pointer + optional glow). Counter-scaled by its owner. */
import Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntTexture } from '../paint/painted';

const A = STUNT_ART;
export type PlateKind = 'start' | 'ramp' | 'end';
export type HAlign = 'left' | 'center' | 'right';

const PLATE_KEY = { start: K.badge.start, ramp: K.badge.plate, end: K.badge.opening } as const;
const TAIL_KEY = { start: K.badge.tailStart, ramp: '', end: K.badge.tail } as const;
const POINTER_INSET = 46;

/** `+4` -> `+ 4`, `-3` -> `− 3` (operator and operand read as two words). */
export function mathText(text: string): string {
  return text.replace(/-/g, '−').replace(/^([+−])(?=\S)/, '$1 ');
}

export class Plate {
  readonly root: Phaser.GameObjects.Container;
  private plate: Phaser.GameObjects.NineSlice;
  private glow: Phaser.GameObjects.NineSlice;
  private text: Phaser.GameObjects.Text;
  private tail?: Phaser.GameObjects.Image;
  private base = 1;
  private pw = 130;
  private ph = 90;

  constructor(scene: Phaser.Scene, readonly kind: PlateKind, depth: number) {
    this.root = scene.add.container(0, 0).setDepth(depth);
    this.glow = scene.add.nineslice(0, 0, stuntTexture(scene, K.badge.glow), undefined, 200, 140, 40, 40, 40, 40).setAlpha(0);
    this.plate = scene.add.nineslice(0, 0, stuntTexture(scene, PLATE_KEY[kind]), undefined, 130, 90, 32, 32, 32, 32);
    this.text = scene.add.text(0, 0, '', {
      fontFamily: A.fontFamily, fontStyle: 'bold', fontSize: `${A.labelFontPx}px`, color: '#ffffff',
      stroke: A.col.labelStroke, strokeThickness: 11, resolution: A.textResolution,
    }).setOrigin(0.5).setScale(A.labelTextScale);
    this.root.add([this.glow, this.plate]);
    if (TAIL_KEY[kind]) { this.tail = scene.add.image(0, 0, stuntTexture(scene, TAIL_KEY[kind])).setOrigin(0.5, 1).setDisplaySize(44, A.plate.tailPx); this.root.add(this.tail); }
    this.root.add(this.text);
  }

  /** Plate width at container scale 1 (px). */
  get width(): number { return this.pw; }

  /** Plate height at container scale 1 (px), without the pointer. */
  get height(): number { return this.ph; }

  setText(t: string): void {
    this.text.setText(mathText(t));
    this.pw = Math.max(this.text.displayWidth + A.plate.padX, 130);
    this.ph = this.text.displayHeight + A.plate.padY;
    this.plate.setSize(this.pw, this.ph);
    this.glow.setSize(this.pw + 84, this.ph + 84);
  }

  private pointerLeft(align: HAlign): number {
    return align === 'left' ? -POINTER_INSET : align === 'right' ? POINTER_INSET - this.pw : -this.pw / 2;
  }

  /** Horizontal bounds of the plate and its pointer at the given world position and scale. */
  pointerSpan(x: number, align: HAlign, scale: number): [number, number] {
    const left = this.pointerLeft(align);
    return [x + left * scale, x + (left + this.pw) * scale];
  }

  /** Plate above a pointer whose tip is the container origin; `align` says which part of the plate the tip points at. */
  private layoutPointer(align: HAlign): void {
    const tail = A.plate.tailPx, x0 = this.pointerLeft(align);
    const cy = -tail + 4 - this.ph / 2;
    this.plate.setPosition(x0 + this.pw / 2, cy);
    this.glow.setPosition(x0 + this.pw / 2, cy);
    this.text.setPosition(x0 + this.pw / 2, cy - 2);
    this.tail?.setPosition(0, 0);
  }

  /** Pointer style (start, end): tip at world (x, y), plate above it. */
  placePointer(x: number, y: number, align: HAlign, scale: number): void {
    this.layoutPointer(align);
    this.base = scale; this.root.setPosition(x, y).setScale(scale);
  }

  /** Free-standing plate (ramp): centred on x, with its top (`below`) or bottom (`above`) edge at y. */
  placeEdge(x: number, y: number, side: 'above' | 'below', scale: number): void {
    const cy = side === 'below' ? this.ph / 2 : -this.ph / 2;
    this.plate.setPosition(0, cy); this.glow.setPosition(0, cy); this.text.setPosition(0, cy - 2);
    this.base = scale; this.root.setPosition(x, y).setScale(scale);
  }

  /** Extra pulse scale (relative to the placed scale) and glow strength 0..1. */
  pulse(scale: number, glow: number): void { this.glow.setAlpha(glow); this.root.setScale(this.base * scale); }

  /** World position of the plate's centre and its glyph height in world px (for fly-to-bottom copies). */
  anchor(): { x: number; y: number; px: number } {
    const k = this.root.scaleX;
    return { x: this.root.x + this.plate.x * k, y: this.root.y + this.plate.y * k, px: A.labelFontPx * A.labelTextScale * k };
  }

  /** Blink (alpha) for the plates. */
  setAlpha(a: number): void { this.root.setAlpha(a); }

  setVisible(v: boolean): void { this.root.setVisible(v); }
  destroy(): void { this.root.destroy(); }
}
