import { circ, ell, fl, line, ol, poly, rr, spec } from '../../run/common/draw';

function doorOpening(c: CanvasRenderingContext2D): void {
  c.moveTo(83, 234);
  c.lineTo(83, 183);
  c.bezierCurveTo(83, 154, 100, 137, 128, 137);
  c.bezierCurveTo(155, 137, 173, 155, 173, 183);
  c.lineTo(173, 234);
  c.closePath();
}

const cottageDoor = spec('faery:piedPiper:openCottageDoor', 258, 259, (g) => {
  ol(g, '#dfb689', (c) => {
    c.moveTo(32, 244);
    c.quadraticCurveTo(24, 191, 31, 104);
    c.quadraticCurveTo(35, 55, 63, 43);
    c.quadraticCurveTo(126, 22, 196, 45);
    c.quadraticCurveTo(230, 67, 229, 107);
    c.lineTo(229, 244);
    c.closePath();
  }, 5);
  ol(g, '#ba725c', (c) => {
    c.moveTo(19, 99);
    c.quadraticCurveTo(27, 40, 81, 33);
    c.quadraticCurveTo(140, -8, 207, 49);
    c.quadraticCurveTo(237, 60, 244, 103);
    c.quadraticCurveTo(226, 113, 211, 92);
    c.quadraticCurveTo(191, 109, 176, 87);
    c.quadraticCurveTo(155, 104, 137, 84);
    c.quadraticCurveTo(118, 108, 100, 86);
    c.quadraticCurveTo(78, 107, 62, 90);
    c.quadraticCurveTo(35, 111, 19, 99);
    c.closePath();
  }, 5);
  for (const [x0, y0, x1, y1] of [[43, 68, 190, 59], [26, 85, 225, 78]]) {
    line(g, x0, y0, x1, y1, 3, '#975546');
  }
  for (const [x, y] of [[52, 119], [203, 129], [223, 193], [41, 205]]) {
    fl(g, '#bb8c6d', rr(x - 11, y - 4, 22, 9, 3));
  }
  const arch = (c: CanvasRenderingContext2D) => {
    c.moveTo(68, 242);
    c.lineTo(68, 181);
    c.bezierCurveTo(68, 143, 91, 122, 128, 122);
    c.bezierCurveTo(167, 122, 189, 143, 189, 181);
    c.lineTo(189, 242);
    c.closePath();
  };
  ol(g, '#935c4b', arch, 6);
  ol(g, '#453644', doorOpening, 5);
  g.save();
  g.globalCompositeOperation = 'destination-out';
  fl(g, '#000000', doorOpening);
  g.restore();
  ol(g, '#9f9b8e', rr(48, 229, 158, 20, 9), 4);
  ol(g, '#caad85', poly([[117, 110], [140, 110], [144, 130], [113, 130]]), 3);
}, 128, 247);

/** A separate backing keeps the paint job's doorway transparent and the peek pose readable. */
export const cottageInterior = spec('faery:piedPiper:cottageInterior', 258, 259, (g) => {
  ol(g, '#453644', doorOpening, 3);
  fl(g, '#624652', ell(127, 226, 36, 8));
}, 128, 247);

// Match the round ears, rosy nose and warm taupe fur from Mouse's Little Door.
const walkingMouse = spec('faery:piedPiper:walkingMouse', 168, 119, (g) => {
  const tail = (c: CanvasRenderingContext2D) => {
    c.moveTo(69, 87);
    c.bezierCurveTo(43, 113, 5, 98, 13, 76);
    c.quadraticCurveTo(17, 69, 23, 73);
  };
  g.beginPath();
  tail(g);
  g.lineWidth = 8;
  g.strokeStyle = '#1b1b3a';
  g.stroke();
  g.lineWidth = 4.6;
  g.strokeStyle = '#b38388';
  g.stroke();
  ol(g, '#b8968d', ell(77, 93, 17, 8, -0.56), 4);
  ol(g, '#c9a79c', ell(111, 96, 16, 8, 0.28), 4);
  ol(g, '#c6a7a0', ell(93, 74, 44, 28, -0.1), 4.5);
  fl(g, '#e4c4a9', ell(108, 85, 23, 11, -0.11));
  ol(g, '#d7b8b0', ell(126, 37, 18, 20, 0.26), 4);
  fl(g, '#f39aab', ell(129, 36, 9, 12, 0.27));
  ol(g, '#c6a7a0', (c) => {
    c.moveTo(88, 62);
    c.bezierCurveTo(90, 35, 111, 36, 129, 47);
    c.bezierCurveTo(142, 49, 151, 60, 155, 72);
    c.quadraticCurveTo(139, 91, 111, 87);
    c.quadraticCurveTo(88, 82, 88, 62);
    c.closePath();
  }, 4);
  ol(g, '#d7b8b0', ell(98, 41, 20, 22, -0.23), 4.4);
  fl(g, '#f39aab', ell(98, 41, 10.5, 13, -0.23));
  fl(g, '#fff9eb', circ(131, 61, 9.3));
  fl(g, '#243343', circ(134, 63, 4.7));
  fl(g, '#fff9eb', circ(135, 61, 1.5));
  ol(g, '#e88791', ell(154, 73, 6, 5.5, 0.12), 2.3);
  line(g, 137, 80, 149, 82, 1.8, '#765963');
  ol(g, '#d7b8b0', ell(126, 86, 13, 6, -0.58), 2.8);
}, 101, 106);

const cobbledEdge = spec('faery:piedPiper:cobbledEdge', 315, 94, (g) => {
  for (const [x, y, w, h, tilt, fill] of [
    [12, 47, 48, 25, 0.04, '#9da2a7'], [66, 42, 45, 25, -0.15, '#afb1a5'], [116, 44, 49, 26, 0.06, '#a49aa5'],
    [169, 46, 45, 23, -0.1, '#9fa7ac'], [219, 43, 44, 23, 0.09, '#b1aa9a'], [270, 45, 32, 21, 0.14, '#9c9baa'],
    [37, 74, 39, 19, 0.11, '#b2a997'], [83, 70, 45, 21, -0.09, '#a7b3ab'], [135, 72, 45, 22, 0.12, '#b9ac9d'],
    [186, 72, 47, 20, 0.04, '#a4a2ac'], [239, 71, 39, 17, -0.1, '#a7afa8'], [284, 70, 21, 13, 0.12, '#b5aa9c'],
  ] as const) {
    g.save();
    g.translate(x + w / 2, y);
    g.rotate(tilt);
    ol(g, fill, (c) => {
      c.moveTo(-w / 2, h * 0.14);
      c.quadraticCurveTo(-w * 0.47, -h * 0.46, -w * 0.14, -h * 0.52);
      c.quadraticCurveTo(w * 0.34, -h * 0.6, w * 0.5, -h * 0.04);
      c.quadraticCurveTo(w * 0.48, h * 0.32, w * 0.13, h * 0.42);
      c.quadraticCurveTo(-w * 0.33, h * 0.52, -w / 2, h * 0.14);
      c.closePath();
    }, 2.8);
    fl(g, '#eee1c5a3', ell(-w * 0.08, -h * 0.2, w * 0.28, h * 0.1, -0.04));
    g.restore();
  }
}, 157, 80);

export const faeryPiperArt = { cottageDoor, walkingMouse, cobbledEdge } as const;
