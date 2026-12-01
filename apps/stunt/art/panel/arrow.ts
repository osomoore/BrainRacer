/**
 * The operation arrow: a big arrow at the math transition (up for plus, down for minus) whose vertical length is the
 * change in height on the course's scale. It is hidden while aiming and grows behind the car during the transfer.
 * Shaft and head are baked once per scene (shared textures); only the sizes change per frame, plus one counter-scaled text.
 */
import Phaser from 'phaser';
import { STUNT, STUNT_ART } from '../../config';
import { labelScale } from './labels';
import { mathText } from './plate';

const A = STUNT_ART;
type Dir = '+' | '-';
const SHAFT_KEY: Record<Dir, string> = { '+': 'stunt:arrow:shaft+', '-': 'stunt:arrow:shaft-' };
const HEAD_KEY: Record<Dir, string> = { '+': 'stunt:arrow:head+', '-': 'stunt:arrow:head-' };
/** Always in front of the course (feature fx included), below the HUD (separate camera). */
const ARROW_DEPTH = A.arrowDepth;
const CAP = 20;                                       // shaft nine-slice end caps (px of texture)

/** Bake the shared shaft / head textures for one colour (once per scene). */
function bake(scene: Phaser.Scene, dir: Dir): void {
  const { shaftW: sw, headW: hw, headH: hh } = A.arrow, col = dir === '+' ? A.arrow.plus : A.arrow.minus;
  if (!scene.textures.exists(SHAFT_KEY[dir])) {
    const t = scene.textures.createCanvas(SHAFT_KEY[dir], sw, CAP * 2 + 8);
    if (t) {
      const c = t.getContext();
      c.fillStyle = col; c.strokeStyle = A.col.labelStroke; c.lineWidth = 8; c.lineJoin = 'round';
      c.fillRect(4, 4, sw - 8, CAP * 2); c.strokeRect(4, 4, sw - 8, CAP * 2);
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(16, 8, 16, CAP * 2 - 8);
      t.refresh();
    }
  }
  if (!scene.textures.exists(HEAD_KEY[dir])) {
    const t = scene.textures.createCanvas(HEAD_KEY[dir], hw, hh);
    if (t) {
      const c = t.getContext();
      c.fillStyle = col; c.strokeStyle = A.col.labelStroke; c.lineWidth = 9; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(hw / 2, 6); c.lineTo(hw - 6, hh - 6); c.lineTo(6, hh - 6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.beginPath(); c.moveTo(hw / 2, 34); c.lineTo(hw / 2 - 56, hh - 30); c.lineTo(hw / 2 - 20, hh - 30); c.closePath(); c.fill();
      t.refresh();
    }
  }
}

export class ArrowArt {
  private shaft: Phaser.GameObjects.NineSlice;
  private head: Phaser.GameObjects.Image;
  private text: Phaser.GameObjects.Text;
  private p = 0;
  private alpha = 1;
  private textScale: number = A.labelTextScale;
  private readonly dir: Dir;

  /**
   * `x`: world x of the arrow's axis; the arrow runs from world y `yFrom` (start height) to `yTo` (result height), head at
   * `yTo`; `label` is the operation text.
   */
  constructor(scene: Phaser.Scene, private x: number, private yFrom: number, private yTo: number, label: string) {
    this.dir = yTo <= yFrom ? '+' : '-';
    bake(scene, this.dir);
    const up = this.dir === '+', d = ARROW_DEPTH;
    this.shaft = scene.add.nineslice(x, yFrom, SHAFT_KEY[this.dir], undefined, A.arrow.shaftW, CAP * 2, 0, 0, CAP, CAP).setOrigin(0.5, up ? 1 : 0).setDepth(d);
    this.head = scene.add.image(x, yFrom, HEAD_KEY[this.dir]).setOrigin(0.5, up ? 0 : 1).setFlipY(!up).setDepth(d);
    this.text = scene.add.text(x, yFrom, mathText(label), {
      fontFamily: A.fontFamily, fontStyle: 'bold', fontSize: `${A.labelFontPx}px`, color: '#ffffff',
      stroke: A.col.labelStroke, strokeThickness: 11, resolution: A.textResolution,
    }).setOrigin(0.5).setDepth(d + 1);
    this.apply();
  }

  /** Label centre (world), its glyph size in world px and its text, or null while hidden. */
  anchor(): { x: number; y: number; px: number } | null {
    return this.text.visible ? { x: this.text.x, y: this.text.y, px: A.labelFontPx * this.textScale } : null;
  }

  /** 0..1: how much of the arrow exists (0 = hidden). */
  setProgress(p: number): void { const v = Phaser.Math.Clamp(p, 0, 1); if (v !== this.p) { this.p = v; this.apply(); } }
  get progress(): number { return this.p; }
  setAlpha(a: number): void { if (a !== this.alpha) { this.alpha = a; this.apply(); } }

  /** Re-size the text for the camera zoom (keeps it readable on screen). */
  setZoom(zoom: number): void {
    // Same size as the start / end values in the gate bars (plate scale x text scale).
    const s = labelScale(zoom, A.labelFontPx, STUNT.minTextPx, A.maxLabelScale) * A.labelTextScale;
    if (s !== this.textScale) { this.textScale = s; this.apply(); }
  }

  private apply(): void {
    const shown = this.p > 0.001 && this.alpha > 0.01;
    for (const o of [this.shaft, this.head, this.text]) o.setVisible(shown).setAlpha(this.alpha);
    if (!shown) return;
    const sgn = this.dir === '+' ? -1 : 1, raw = Math.abs(this.yTo - this.yFrom);
    // The body keeps room for the numeral even for one unit; larger operands keep length = operand.
    // The label is as big as the gate-bar values, so the body grows to contain it (width and minimum length).
    const pad = A.arrow.labelPad;
    const textW = this.text.width * this.textScale + 2 * pad, textH = this.text.height * this.textScale + 2 * pad;
    const shaftW = Math.max(A.arrow.shaftW, textW), shaftMin = Math.max(A.arrow.shaftMin, textH);
    const headFull = Math.min(A.arrow.headH, Math.max(A.arrow.headMin, raw * 0.45));
    const total = Math.max(raw, shaftMin + headFull), len = total * this.p, headH = Math.min(headFull, len);
    const headW = Math.max(headH * A.arrow.headW / A.arrow.headH, shaftW * A.arrow.headW / A.arrow.shaftW);
    const shaftLen = Math.max(0, len - headH);
    this.head.setDisplaySize(headW, headH).setPosition(this.x, this.yFrom + sgn * len);
    this.shaft.setVisible(shown && shaftLen > 1).setSize(shaftW, Math.max(2, shaftLen));
    this.text.setScale(this.textScale).setPosition(this.x, this.yFrom + sgn * (shaftLen > shaftMin * 0.7 ? shaftLen / 2 : len / 2)).setVisible(shown && this.p > 0.5);
  }

  destroy(): void { this.shaft.destroy(); this.head.destroy(); this.text.destroy(); }
}
