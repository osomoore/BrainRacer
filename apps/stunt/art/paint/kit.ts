/** Tiny pure Canvas 2D helpers for the stunt shape drawings (no Phaser, no DOM types beyond the 2D context). */
import { STUNT_ART } from '../../config';

export type G = CanvasRenderingContext2D;
export type DrawFn = (g: G, w: number, h: number) => void;
export const C = STUNT_ART.col;
export const INK = C.ink;

export function rrPath(g: G, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

/** Fill the current path, then a thick dark outline. */
export function fillOl(g: G, fill: string | CanvasGradient, lw = 5, line: string = INK): void {
  g.fillStyle = fill; g.fill();
  g.lineWidth = lw; g.strokeStyle = line; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
}

export function circle(g: G, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
export function ell(g: G, x: number, y: number, rx: number, ry: number): void { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
export function vGrad(g: G, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
export function poly(g: G, pts: readonly (readonly [number, number])[]): void {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
}
export function star(g: G, cx: number, cy: number, ro: number, ri: number, pts = 5, rot = -Math.PI / 2): void {
  g.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? ro : ri, a = rot + (i * Math.PI) / pts;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
}
export function gloss(g: G, x: number, y: number, rx: number, ry: number, a = 0.45): void {
  g.save(); g.globalAlpha = a; ell(g, x, y, rx, ry); g.fillStyle = '#fff'; g.fill(); g.restore();
}
