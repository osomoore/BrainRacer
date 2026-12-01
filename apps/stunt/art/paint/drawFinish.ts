import { STUNT_ART } from '../../config';

/** Draw the arch (pure canvas; also the paint-pass fallback). */
export function drawFinishBanner(g: CanvasRenderingContext2D, w: number, h: number): void {
  const ink = STUNT_ART.col.ink;
  const post = 34, top = 14, bar = 150;
  for (const x of [8, w - 8 - post]) {
    g.fillStyle = ink; g.fillRect(x - 5, top, post + 10, h - top);
    g.fillStyle = '#f1f3f5'; g.fillRect(x, top + 5, post, h - top - 10);
    g.fillStyle = '#e03131';
    for (let y = top + 40; y < h - 20; y += 64) g.fillRect(x, y, post, 32);
  }
  const bx = 8 + post - 4, bw = w - 2 * (8 + post) + 8;
  g.fillStyle = ink; g.fillRect(bx - 5, top - 5, bw + 10, bar + 10);
  const cell = bar / 4;
  for (let i = 0; i * cell < bw; i++) for (let j = 0; j < 4; j++) {
    g.fillStyle = (i + j) % 2 ? '#212529' : '#ffffff';
    g.fillRect(bx + i * cell, top + j * cell, Math.min(cell, bw - i * cell), cell);
  }
  g.fillStyle = '#ffd43b'; g.fillRect(bx + bw * 0.16, top + 22, bw * 0.68, bar - 44);
  g.font = `900 ${bar * 0.62}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = ink; g.fillStyle = '#e03131';
  g.strokeText('FINISH', bx + bw / 2, top + bar / 2 + 4); g.fillText('FINISH', bx + bw / 2, top + bar / 2 + 4);
}
