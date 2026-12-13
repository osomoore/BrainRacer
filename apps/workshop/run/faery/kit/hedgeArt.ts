import { Rng } from '../../../core/rng';
import { bakeKey, circ, ell, fl, ol, poly, spec, vGradient } from '../../common/draw';
import type Phaser from 'phaser';

export const MEADOW_DEPTH = 620;
export const meadowPath = (scene: Phaser.Scene) => bakeKey(scene, 'faery:meadowPath', 512, MEADOW_DEPTH, (g) => {
  const rng = new Rng(439);
  g.fillStyle = vGradient(g, MEADOW_DEPTH, '#8db563', '#3e7759', [0.36, '#699b59']);
  g.fillRect(0, 0, 512, MEADOW_DEPTH);
  for (let i = 0; i < 108; i++) {
    fl(g, rng.pick(['#487a503f', '#accb7254', '#366c5640']), ell(rng.range(16, 496), rng.range(8, MEADOW_DEPTH - 15), rng.range(4, 16), rng.range(2, 5)));
  }
  const edge = (x: number) => Math.sin(x * 2 * Math.PI / 512) * 4 + Math.sin(x * 6 * Math.PI / 512) * 2;
  fl(g, '#b7bf75', (c) => {
    c.moveTo(0, 20);
    for (let x = 0; x <= 512; x += 4) c.lineTo(x, 20 + edge(x));
    for (let x = 512; x >= 0; x -= 4) c.lineTo(x, 69 + edge(x));
    c.closePath();
  });
  for (let i = 0; i < 24; i++) {
    fl(g, rng.pick(['#d2c98c', '#a4aa69']), ell(rng.range(6, 506), rng.range(27, 61), rng.range(2, 6), rng.range(1, 3)));
  }
});

/** A reusable bramble clump, baked at the obstacle's dimensions. */
export function bramble(width: number, height: number, seed: number) {
  const pad = 26;
  const w = width + pad * 2, h = height + pad * 2;
  const foot = h - pad;
  return spec(`faery:bramble:${width}:${height}:${seed}`, w, h, (g) => {
    const rng = new Rng(seed);
    const silhouette = (c: CanvasRenderingContext2D) => {
      c.moveTo(pad, foot);
      for (let i = 0; i <= 16; i++) {
        const a = Math.PI * (1 - i / 16);
        const x = w / 2 + Math.cos(a) * width / 2;
        const y = foot - Math.sin(a) * (height - (i % 2) * 12);
        const next = Math.PI * (1 - (i + 0.62) / 16);
        if (i === 0 || i === 16) c.lineTo(x, y);
        else c.quadraticCurveTo(x, y - 15, w / 2 + Math.cos(next) * width / 2, foot - Math.sin(next) * (height - 9));
      }
      c.quadraticCurveTo(w / 2, foot + 17, pad, foot);
      c.closePath();
    };
    const leaves = vGradient(g, foot, '#b3d972', '#23614b', [0.57, '#538d51']);
    // The amber thorns sit behind the leaves so their tips read against the sky.
    for (let i = 1; i < 17; i++) {
      const a = Math.PI * i / 18;
      const x = w / 2 + Math.cos(a) * (width / 2 - 6);
      const y = foot - Math.sin(a) * (height - 9);
      const tip = rng.int(18, 30);
      ol(g, '#efbd74', poly([[x - 13, y + 14], [x + 19, y + 13], [x + Math.cos(a) * tip, y - Math.sin(a) * tip]]), 3);
    }
    ol(g, leaves, silhouette, 5);
    g.save();
    g.beginPath();
    silhouette(g);
    g.clip();
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? '#355f46' : '#638749';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(w * (0.2 + i * 0.19), foot);
      g.bezierCurveTo(w * 0.72, foot * 0.75, w * 0.29, foot * 0.55, w * (0.26 + i * 0.16), foot * 0.24);
      g.stroke();
    }
    for (let i = 0; i < width * height / 1200; i++) {
      const x = rng.range(pad, w - pad);
      const y = rng.range(pad, foot);
      const r = rng.range(8, 26);
      const angle = rng.range(-1.35, 1.35);
      const color = rng.pick(['#398358', '#74ac56', '#548f4f', '#90bd61', '#2c7655']);
      fl(g, color, ell(x, y, r, r * 0.48, angle));
      fl(g, '#e4f2b136', ell(x - 2, y - 2, r * 0.68, 1.5, angle));
    }
    for (let i = 0; i < 9; i++) {
      const x = rng.range(w * 0.26, w * 0.74), y = rng.range(h * 0.44, h * 0.83);
      fl(g, '#783c62', circ(x, y, 8));
      fl(g, '#d76d88', circ(x - 2, y - 2, 5));
      fl(g, '#ffccd0', circ(x - 3, y - 4, 2));
    }
    g.restore();
  }, w / 2, foot);
}
