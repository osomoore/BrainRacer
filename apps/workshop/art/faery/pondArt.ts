import { ell, fl, line, ol, spec, type Ctx2D } from '../../run/common/draw';

const lilyPad = spec('faery:pondArt:lilyPad', 234, 82, (g) => {
  const leaf = (c: Ctx2D) => {
    c.moveTo(141, 44);
    c.lineTo(221, 21);
    c.bezierCurveTo(194, 1, 64, 1, 24, 24);
    c.bezierCurveTo(-6, 40, 11, 60, 56, 66);
    c.bezierCurveTo(119, 77, 214, 69, 225, 46);
    c.lineTo(141, 44);
    c.closePath();
  };
  g.save();
  g.translate(0, 6);
  ol(g, '#337356', leaf, 4);
  g.restore();
  ol(g, '#80ae5a', leaf, 4);
  for (const [x, y] of [[50, 21], [29, 44], [71, 59], [143, 62], [121, 16]]) {
    g.beginPath();
    g.moveTo(141, 44);
    g.quadraticCurveTo((x + 141) / 2 + 3, y + 5, x, y);
    g.strokeStyle = '#b6cd79';
    g.lineWidth = 2.7;
    g.stroke();
  }
  fl(g, '#588e58', ell(77, 32, 10, 4, -0.15));
  fl(g, '#d1dfaa', ell(74, 31, 5.5, 2, -0.15));
  fl(g, '#52895b', ell(103, 52, 7, 3, -0.25));
  fl(g, '#d1dfaa', ell(101, 51, 3.8, 1.5, -0.25));
}, 112, 63);

const waterLily = spec('faery:pondArt:waterLily', 154, 108, (g) => {
  const petal = (x: number, y: number, angle: number, width: number, height: number, color: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    ol(g, color, (c) => {
      c.moveTo(0, 0);
      c.bezierCurveTo(-width, -height * 0.42, -width * 0.66, -height * 0.75, 0, -height);
      c.bezierCurveTo(width * 0.66, -height * 0.75, width, -height * 0.42, 0, 0);
      c.closePath();
    }, 3.1);
    line(g, 0, -7, 0, -height * 0.72, 2.5, '#fce8d6');
    g.restore();
  };
  petal(76, 88, 0.02, 28, 80, '#eab4cc');
  petal(72, 90, -0.59, 28, 68, '#f1b3c6');
  petal(82, 90, 0.59, 28, 70, '#d994ba');
  petal(72, 91, -1.13, 24, 64, '#e7a3bf');
  petal(86, 92, 1.14, 22, 64, '#f1aec2');
  ol(g, '#f3c66d', ell(79, 70, 19, 15), 2.8);
  fl(g, '#fff0ad', ell(76, 66, 8, 5, -0.2));
  petal(80, 99, -0.84, 20, 46, '#f8cbd6');
  petal(81, 99, 0.82, 20, 47, '#edabcb');
}, 78, 100);

const cattails = spec('faery:pondArt:cattails', 170, 211, (g) => {
  for (const [x, y, base] of [[49, 61, 68], [85, 23, 90], [126, 49, 98]]) {
    g.beginPath();
    g.moveTo(base, 201);
    g.quadraticCurveTo(base + 2, y + 47, x, y);
    g.lineWidth = 7;
    g.strokeStyle = '#1b1b3a';
    g.stroke();
    g.lineWidth = 3.5;
    g.strokeStyle = '#82a154';
    g.stroke();
    ol(g, '#9a633f', ell(x, y + 14, 8, 22, (x - base) * 0.009), 3.5);
    fl(g, '#cc9560', ell(x - 2, y + 12, 2.4, 13, (x - base) * 0.009));
  }
  const blade = (base: number, tipX: number, tipY: number, fill: string) => ol(g, fill, (c) => {
    c.moveTo(base - 7, 202);
    c.quadraticCurveTo((base + tipX) / 2, tipY + 54, tipX, tipY);
    c.quadraticCurveTo((base + tipX) / 2 + 16, tipY + 40, base + 7, 202);
    c.closePath();
  }, 3.4);
  blade(65, 12, 113, '#6d9c63');
  blade(75, 39, 93, '#91ae68');
  blade(94, 113, 100, '#7da969');
  blade(105, 160, 114, '#5d9460');
  blade(86, 88, 110, '#a6bd6f');
}, 86, 203);

const steppingStone = spec('faery:pondArt:steppingStone', 160, 86, (g) => {
  ol(g, '#778c91', (c) => {
    c.moveTo(8, 58);
    c.quadraticCurveTo(10, 35, 33, 22);
    c.quadraticCurveTo(73, 7, 116, 18);
    c.quadraticCurveTo(150, 29, 151, 62);
    c.quadraticCurveTo(110, 79, 64, 75);
    c.quadraticCurveTo(23, 78, 8, 58);
    c.closePath();
  }, 4);
  fl(g, '#adc3bf', (c) => {
    c.moveTo(17, 51);
    c.quadraticCurveTo(29, 26, 68, 25);
    c.quadraticCurveTo(111, 16, 138, 43);
    c.quadraticCurveTo(102, 48, 72, 53);
    c.quadraticCurveTo(37, 64, 17, 51);
    c.closePath();
  });
  fl(g, '#d6d9c7', ell(62, 35, 20, 4.5, -0.15));
  fl(g, '#708f73', ell(26, 62, 11, 4, 0.23));
  fl(g, '#7fa278', ell(40, 65, 8, 3.2, 0.13));
}, 78, 72);

export const faeryPondArt = { lilyPad, waterLily, cattails, steppingStone } as const;
