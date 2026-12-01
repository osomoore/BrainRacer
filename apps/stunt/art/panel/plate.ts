/** A math label: nine-slice plate + big outlined number (+ optional glow). Counter-scaled by its owner. */
import Phaser from 'phaser';
import { STUNT_ART } from '../../config';
import { K } from '../textures';
import { stuntTexture } from '../paint/painted';

const A = STUNT_ART;
export type PlateKind = 'start' | 'ramp' | 'end';

const PLATE_KEY = { start: K.badge.start, ramp: K.badge.plate, end: K.badge.opening } as const;

/** `+4` -> `+ 4`, `-3` -> `− 3` (operator and operand read as two words). */
export function mathText(text: string): string {
  return text.replace(/-/g, '−').replace(/^([+−])(?=\S)/, '$1 ');
}

export class Plate {
  readonly root: Phaser.GameObjects.Container;
  private plate: Phaser.GameObjects.NineSlice;
  private glow: Phaser.GameObjects.NineSlice;
  private text: Phaser.GameObjects.Text;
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
    this.root.add([this.glow, this.plate, this.text]);
  }

  /** Plate width at container scale 1 (px). */
  get width(): number { return this.pw; }

  /** Plate height at container scale 1 (px). */
  get height(): number { return this.ph; }

  setText(t: string): void {
    this.text.setText(mathText(t));
    this.pw = Math.max(this.text.displayWidth + A.plate.padX, 130);
    this.ph = this.text.displayHeight + A.plate.padY;
    this.plate.setSize(this.pw, this.ph);
    this.glow.setSize(this.pw + 84, this.ph + 84);
  }

  /** Horizontal bounds of a plate centred on `x` at the given scale. */
  span(x: number, scale: number): [number, number] {
    return [x - this.pw * scale / 2, x + this.pw * scale / 2];
  }

  /** Plate centred on world (x, y) (a value embedded in a gate bar). */
  placeCenter(x: number, y: number, scale: number): void {
    this.plate.setPosition(0, 0); this.glow.setPosition(0, 0); this.text.setPosition(0, -2);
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

  /** Alpha (blink and fade). */
  setAlpha(a: number): void { this.root.setAlpha(a); this.root.setVisible(a > 0.01); }

  setVisible(v: boolean): void { this.root.setVisible(v); }
  destroy(): void { this.root.destroy(); }
}
