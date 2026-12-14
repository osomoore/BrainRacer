import { ell, fl, line, ol, spec } from '../../run/common/draw';

const windCloud = spec('faery:lateArt:windCloud', 304, 144, (g) => {
  ol(g, '#d6e8ed', (c) => {
    c.moveTo(34, 105);
    c.bezierCurveTo(4, 91, 17, 60, 47, 62);
    c.bezierCurveTo(41, 42, 58, 22, 84, 28);
    c.bezierCurveTo(106, 3, 152, 6, 166, 29);
    c.bezierCurveTo(194, 20, 214, 30, 219, 44);
    c.bezierCurveTo(251, 26, 278, 47, 274, 68);
    c.bezierCurveTo(303, 79, 300, 113, 269, 117);
    c.bezierCurveTo(209, 133, 89, 135, 34, 105);
    c.closePath();
  }, 4);
  fl(g, '#f7f8e8', (c) => {
    c.moveTo(44, 77);
    c.quadraticCurveTo(62, 53, 95, 57);
    c.quadraticCurveTo(117, 29, 154, 48);
    c.quadraticCurveTo(178, 42, 190, 62);
    c.quadraticCurveTo(216, 48, 244, 65);
    c.quadraticCurveTo(175, 84, 116, 84);
    c.quadraticCurveTo(76, 98, 44, 77);
    c.closePath();
  });
}, 152, 125);

const windGrass = spec('faery:lateArt:windGrass', 215, 138, (g) => {
  for (const [x, y, endX, endY, tone] of [
    [53, 128, 62, 40, '#589161'], [73, 131, 106, 21, '#6bab62'], [102, 130, 149, 38, '#7cad67'],
    [120, 129, 183, 68, '#8dbc70'], [141, 130, 190, 92, '#6b9c68'], [43, 131, 27, 83, '#85af6a'],
  ] as const) {
    ol(g, tone, (c) => {
      c.moveTo(x - 9, y);
      c.quadraticCurveTo(x + 1, (y + endY) / 2, endX, endY);
      c.quadraticCurveTo(endX + 23, endY + 7, x + 8, y);
      c.closePath();
    }, 3);
  }
  for (const [x, y, bx, by, color] of [[136, 30, 103, 120, '#f0c065'], [179, 53, 132, 122, '#e8a8ac']] as const) {
    line(g, bx, by, x, y, 3.5, '#506e55');
    for (const a of [-Math.PI / 2, -Math.PI / 10, Math.PI * 0.3, Math.PI * 0.7, Math.PI * 1.1]) {
      ol(g, color, ell(x + 8 * Math.cos(a), y + 8 * Math.sin(a), 7, 5, a), 2);
    }
    fl(g, '#f5de95', ell(x, y, 5, 4));
  }
}, 108, 130);

const windRibbon = spec('faery:lateArt:windRibbon', 285, 108, (g) => {
  ol(g, '#ebf6f5', (c) => {
    c.moveTo(11, 65);
    c.bezierCurveTo(80, 74, 139, 26, 201, 31);
    c.bezierCurveTo(227, 32, 241, 46, 232, 57);
    c.bezierCurveTo(224, 65, 213, 61, 215, 52);
    c.bezierCurveTo(206, 62, 219, 78, 233, 72);
    c.bezierCurveTo(266, 60, 264, 35, 234, 24);
    c.bezierCurveTo(164, -3, 98, 49, 11, 65);
    c.closePath();
  }, 2.2);
  fl(g, '#b2d9e1', (c) => {
    c.moveTo(69, 69);
    c.bezierCurveTo(121, 62, 170, 44, 194, 40);
    c.quadraticCurveTo(213, 38, 224, 43);
    c.quadraticCurveTo(200, 29, 168, 38);
    c.quadraticCurveTo(107, 50, 69, 69);
    c.closePath();
  });
  ol(g, '#d6edf1', (c) => {
    c.moveTo(38, 89);
    c.bezierCurveTo(87, 91, 134, 66, 171, 72);
    c.bezierCurveTo(124, 78, 95, 102, 38, 89);
    c.closePath();
  }, 1.8);
}, 143, 95);

export const faeryWindArt = { windCloud, windGrass, windRibbon } as const;
