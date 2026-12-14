import { ell, fl, line, ol, poly, spec } from '../../run/common/draw';
import { trollAside } from './lateTravelArt';

const curseCrystal = spec('faery:newStory:curse-crystal', 215, 260, (g) => {
  ol(g, '#607d92', (c) => {
    c.moveTo(18, 236);
    c.quadraticCurveTo(40, 219, 77, 221);
    c.quadraticCurveTo(105, 208, 135, 220);
    c.quadraticCurveTo(171, 216, 197, 238);
    c.quadraticCurveTo(142, 254, 79, 250);
    c.quadraticCurveTo(46, 249, 18, 236);
    c.closePath();
  }, 4.5);
  fl(g, '#b7d7df', ell(103, 228, 54, 12, -0.06));
  ol(g, '#97c9db', poly([[40, 220], [27, 174], [40, 115], [66, 131], [82, 193], [70, 227]]), 4);
  fl(g, '#d3edf2', poly([[40, 115], [53, 174], [40, 220], [29, 173]]));
  ol(g, '#9db2e0', poly([[150, 222], [135, 164], [159, 101], [182, 117], [190, 175], [180, 225]]), 4);
  fl(g, '#d7dcf5', poly([[159, 101], [163, 165], [150, 222], [136, 165]]));
  ol(g, '#8fc9dd', poly([[78, 217], [65, 111], [96, 30], [128, 13], [155, 60], [148, 169], [127, 227]]), 5);
  fl(g, '#d8eff7', poly([[128, 13], [114, 88], [99, 193], [78, 217], [66, 112], [96, 30]]));
  fl(g, '#7d98cd', poly([[128, 13], [155, 60], [148, 169], [127, 227], [99, 193], [115, 86]]));
  fl(g, '#a9d5eb', poly([[128, 13], [141, 67], [128, 129], [114, 88]]));
  line(g, 82, 110, 113, 92, 3.2, '#f5f7ff');
  line(g, 115, 91, 136, 104, 2.8, '#c4d9f4');
  // The purple knot makes the enchantment distinct from ordinary ice.
  ol(g, '#e6d8fb', ell(111, 144, 21, 26, 0.17), 3.2);
  fl(g, '#a082c9', poly([[114, 124], [128, 143], [107, 165], [96, 145]]));
  fl(g, '#f8efff', poly([[114, 124], [111, 143], [96, 145]]));
  fl(g, '#b9d8e1', ell(149, 236, 15, 4, 0.08));
}, 108, 244);

const frostRim = spec('faery:newStory:frost-rim', 260, 105, (g) => {
  ol(g, '#a5ceda', (c) => {
    c.moveTo(7, 80);
    c.quadraticCurveTo(33, 72, 48, 55);
    c.quadraticCurveTo(67, 59, 79, 48);
    c.quadraticCurveTo(99, 55, 118, 55);
    c.quadraticCurveTo(143, 33, 166, 56);
    c.quadraticCurveTo(178, 65, 202, 61);
    c.quadraticCurveTo(224, 74, 253, 79);
    c.quadraticCurveTo(239, 94, 200, 92);
    c.quadraticCurveTo(159, 100, 134, 89);
    c.quadraticCurveTo(89, 98, 62, 90);
    c.quadraticCurveTo(19, 98, 7, 80);
    c.closePath();
  }, 3);
  fl(g, '#e2f4ee', (c) => {
    c.moveTo(15, 80);
    c.quadraticCurveTo(53, 72, 73, 55);
    c.quadraticCurveTo(96, 66, 120, 62);
    c.quadraticCurveTo(144, 40, 164, 61);
    c.quadraticCurveTo(204, 74, 225, 72);
    c.quadraticCurveTo(199, 86, 169, 78);
    c.quadraticCurveTo(144, 89, 115, 76);
    c.quadraticCurveTo(65, 91, 15, 80);
    c.closePath();
  });
  for (const [x, y, h, dx] of [[52, 70, 28, -11], [84, 69, 39, -8], [147, 69, 39, 7], [173, 76, 29, 17], [209, 82, 22, 10]]) {
    ol(g, '#c1e0eb', poly([[x - 7, y], [x + dx, y - h], [x + 7, y]]), 2.2);
    line(g, x, y - 3, x + dx, y - h + 6, 1.8, '#f3faf4');
  }
  fl(g, '#77abba', ell(83, 89, 13, 3.5));
  fl(g, '#77abba', ell(199, 89, 15, 3.7));
}, 130, 92);

const frozenPool = spec('faery:newStory:frozen-pool', 340, 115, (g) => {
  ol(g, '#5d91ad', (c) => {
    c.moveTo(18, 57);
    c.bezierCurveTo(42, 37, 96, 22, 140, 28);
    c.bezierCurveTo(188, 20, 237, 28, 272, 36);
    c.bezierCurveTo(321, 36, 343, 69, 313, 84);
    c.bezierCurveTo(246, 103, 194, 91, 142, 98);
    c.bezierCurveTo(69, 105, 4, 87, 18, 57);
    c.closePath();
  }, 4);
  fl(g, '#a6d6e0', (c) => {
    c.moveTo(29, 56);
    c.bezierCurveTo(75, 29, 115, 27, 159, 31);
    c.bezierCurveTo(221, 24, 279, 45, 306, 47);
    c.bezierCurveTo(339, 69, 294, 84, 260, 82);
    c.bezierCurveTo(205, 89, 169, 82, 131, 91);
    c.bezierCurveTo(81, 89, 24, 83, 29, 56);
    c.closePath();
  });
  fl(g, '#d5edf3', ell(143, 48, 82, 9.7, -0.05));
  fl(g, '#cae6ea', ell(239, 69, 65, 9, 0.04));
  for (const points of [
    [[88, 47], [109, 57], [129, 53], [143, 67], [161, 67]],
    [[146, 39], [163, 50], [179, 52], [188, 61], [207, 65]],
    [[204, 37], [211, 49], [236, 53], [251, 47]],
    [[242, 70], [255, 63], [280, 65]],
    [[87, 71], [112, 75], [130, 69]],
  ] as const) {
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i - 1], [x2, y2] = points[i];
      line(g, x1, y1, x2, y2, 2.4, '#76aec5');
    }
  }
  fl(g, '#eaf7f4', ell(57, 67, 16, 4.5, -0.14));
  fl(g, '#dbeef6', ell(278, 56, 16, 3.2, 0.19));
}, 170, 95);

export const faeryThawArt = { curseCrystal, frostRim, frozenPool, trollAside } as const;
