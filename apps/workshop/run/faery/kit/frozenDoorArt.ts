import type Phaser from 'phaser';
import { Rng } from '../../../core/rng';
import { bakeKey, circ, ell, fl, line, ol, poly, rr, spec, vGradient } from '../../common/draw';

type Brush = (c: CanvasRenderingContext2D) => void;

export const SNOW_DEPTH = 620;
export const snowPath = (scene: Phaser.Scene) => bakeKey(scene, 'faery:frozen-path', 512, SNOW_DEPTH, (g) => {
  g.fillStyle = vGradient(g, SNOW_DEPTH, '#f2fbff', '#c0d8e9', [0.35, '#dfedf6']);
  g.fillRect(0, 0, 512, SNOW_DEPTH);
  fl(g, '#e3eef8', (c) => {
    c.moveTo(0, 34);
    c.bezierCurveTo(112, 34, 174, 54, 282, 49);
    c.quadraticCurveTo(388, 35, 512, 34);
    c.lineTo(512, 111);
    c.bezierCurveTo(356, 110, 262, 129, 167, 121);
    c.quadraticCurveTo(92, 109, 0, 111); c.closePath();
  });
  const rng = new Rng(879);
  for (let i = 0; i < 80; i++) {
    fl(g, rng.pick(['#c7dfed6b', '#ffffff99', '#b6d0e43d']), ell(rng.range(27, 485), rng.range(13, 605), rng.range(4, 25), rng.range(1.4, 4)));
  }
});

const arch = (x: number, y: number, w: number, h: number): Brush => (g) => {
  const radius = w / 2;
  g.moveTo(x, y + h);
  g.lineTo(x, y + radius);
  g.arc(x + radius, y + radius, radius, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
};

export const frostedArch = () => spec('faery:frozen-arch', 536, 402, (g) => {
  const wall = (c: CanvasRenderingContext2D) => {
    c.moveTo(20, 388); c.lineTo(24, 228); c.quadraticCurveTo(50, 207, 89, 212);
    c.lineTo(102, 168); c.quadraticCurveTo(268, -102, 434, 168);
    c.lineTo(447, 212); c.quadraticCurveTo(491, 197, 511, 228); c.lineTo(516, 388); c.closePath();
  };
  ol(g, vGradient(g, 390, '#9baabc', '#535e7a'), wall, 6);
  g.save();
  g.beginPath(); wall(g); g.clip();
  for (let row = 0; row < 5; row++) {
    const y = 140 + row * 55;
    for (let x = -54 + (row % 2) * 46; x < 510; x += 92) {
      ol(g, row % 2 ? '#8293aa' : '#76899f', rr(x + 7, y, 84, 47, 8), 2.5);
      line(g, x + 19, y + 11, x + 61, y + 11, 3, '#a6b6c3');
    }
  }
  g.restore();
  const rim = arch(130, 70, 276, 319);
  ol(g, '#bcc8d0', rim, 6);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * (1 - i / 7);
    line(g, 268 + Math.cos(a) * 112, 208 - Math.sin(a) * 112, 268 + Math.cos(a) * 138, 208 - Math.sin(a) * 138, 3, '#77889e');
  }
  ol(g, '#e0f2fb', (c) => {
    c.moveTo(97, 154); c.quadraticCurveTo(154, 25, 258, 36);
    c.quadraticCurveTo(363, 27, 423, 153);
    c.quadraticCurveTo(408, 181, 381, 148);
    c.quadraticCurveTo(327, 68, 268, 72);
    c.quadraticCurveTo(208, 67, 154, 146);
    c.quadraticCurveTo(111, 177, 97, 154); c.closePath();
  }, 4);
}, 268, 388);

export const doorway = () => spec('faery:frozen-opening', 244, 296, (g) => {
  const hole = arch(7, 6, 230, 281);
  const light = g.createRadialGradient(122, 212, 15, 122, 227, 175);
  light.addColorStop(0, '#ffdd8e'); light.addColorStop(0.6, '#87545e'); light.addColorStop(1, '#332c53');
  ol(g, light, hole, 5);
}, 122, 286);

export const woodenDoor = () => spec('faery:frozen-wood', 244, 296, (g) => {
  const shape = arch(7, 6, 230, 281);
  ol(g, vGradient(g, 290, '#b67f55', '#714550'), shape, 5);
  g.save();
  g.beginPath(); shape(g); g.clip();
  for (let x = 44; x < 236; x += 42) {
    line(g, x, 27, x, 287, 3, '#67434b');
    line(g, x + 5, 73, x + 5, 241, 3, '#d29967');
  }
  for (const y of [139, 242]) {
    ol(g, '#6d6476', rr(5, y, 231, 19, 6), 3);
    for (const x of [22, 211]) fl(g, '#ddd2c9', circ(x, y + 10, 4));
  }
  g.restore();
  ol(g, '#ebbd71', circ(196, 201, 12), 3.5);
}, 7, 286);

export const iceSeal = (w: number, h: number) => spec(`faery:frozen-seal:${w}:${h}`, w + 24, h + 24, (g) => {
  const border = poly([
    [14, h + 10], [9, h * 0.62], [w * 0.12, h * 0.29], [w * 0.38, h * 0.08],
    [w * 0.64, 10], [w * 0.87, h * 0.16], [w + 7, h * 0.47], [w + 16, h + 9],
  ]);
  ol(g, vGradient(g, h, '#d5f9ff', '#6d9cd8', [0.72, '#80d9eb']), border, 5.5);
  g.save();
  g.beginPath(); border(g); g.clip();
  fl(g, '#ecfcffb8', poly([[0, h * 0.26], [w * 0.72, 0], [w * 0.28, h], [w * 0.03, h]]));
  fl(g, '#b2eafd', poly([[w * 0.72, 0], [w, h * 0.57], [w * 0.45, h]]));
  fl(g, '#92cfec', poly([[w * 0.45, h], [w, h * 0.57], [w + 24, h + 24]]));
  fl(g, '#ffffffa0', poly([[w * 0.13, h * 0.31], [w * 0.63, h * 0.08], [w * 0.58, h * 0.17], [w * 0.11, h * 0.5]]));
  const rand = new Rng(h);
  for (let i = 0; i < 28; i++) fl(g, '#e8faff77', circ(rand.range(16, w), rand.range(16, h), rand.range(2, 5)));
  g.restore();
}, (w + 24) / 2, h + 9);
