import { ell, fl, line, ol, spec, type Ctx2D } from '../../run/common/draw';

const forkedOak = spec('faery:darkWood:forkedOak', 476, 608, (g) => {
  ol(g, '#513b51', (c) => {
    c.moveTo(139, 590);
    c.bezierCurveTo(184, 557, 197, 454, 179, 329);
    c.bezierCurveTo(176, 288, 167, 239, 138, 207);
    c.lineTo(164, 176);
    c.bezierCurveTo(194, 191, 211, 225, 224, 254);
    c.bezierCurveTo(234, 208, 264, 159, 305, 150);
    c.lineTo(323, 182);
    c.bezierCurveTo(273, 214, 251, 278, 255, 346);
    c.bezierCurveTo(263, 436, 251, 545, 293, 579);
    c.quadraticCurveTo(322, 592, 371, 586);
    c.quadraticCurveTo(329, 608, 263, 594);
    c.quadraticCurveTo(208, 607, 139, 590);
    c.closePath();
  }, 6);
  for (const [x0, y0, x1, y1, x2, y2] of [[192, 567, 222, 512, 215, 422], [253, 560, 233, 483, 237, 396], [223, 358, 234, 307, 250, 266]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x1, y1, x2, y2);
    g.strokeStyle = '#805c63';
    g.lineWidth = 7;
    g.stroke();
  }
  ol(g, '#324e53', (c) => {
    c.moveTo(20, 167);
    c.bezierCurveTo(1, 135, 23, 93, 65, 92);
    c.bezierCurveTo(63, 54, 107, 25, 148, 43);
    c.bezierCurveTo(165, 3, 239, 4, 265, 38);
    c.bezierCurveTo(310, 13, 357, 32, 369, 74);
    c.bezierCurveTo(411, 70, 456, 101, 441, 145);
    c.bezierCurveTo(483, 171, 459, 217, 417, 217);
    c.bezierCurveTo(390, 254, 319, 252, 287, 227);
    c.bezierCurveTo(251, 269, 186, 254, 154, 227);
    c.bezierCurveTo(107, 249, 61, 221, 56, 201);
    c.quadraticCurveTo(26, 199, 20, 167);
    c.closePath();
  }, 6);
  for (const [x, y, rx, ry] of [[91, 143, 48, 38], [142, 100, 64, 32], [230, 77, 60, 36], [320, 112, 65, 35], [389, 154, 44, 31], [244, 158, 86, 39]]) {
    fl(g, '#486960', ell(x, y, rx, ry, -0.15));
  }
  fl(g, '#5b7668', ell(229, 65, 39, 14, -0.12));
}, 232, 592);

const fern = spec('faery:darkWood:fern', 182, 126, (g) => {
  for (const [x, y, tone] of [[13, 43, '#4d8080'], [48, 19, '#64a18a'], [96, 8, '#71a787'], [139, 21, '#77a78a'], [171, 49, '#54897c']] as const) {
    const stem = (c: Ctx2D) => {
      c.moveTo(92, 117);
      c.quadraticCurveTo(94, y + 19, x, y);
    };
    g.beginPath();
    stem(g);
    g.lineWidth = 6.5;
    g.strokeStyle = '#1b1b3a';
    g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = '#69a38a';
    g.stroke();

    for (let tier = 1; tier <= 4; tier++) {
      const t = tier / 5;
      const px = 92 * (1 - t) ** 2 + 188 * t * (1 - t) + x * t ** 2;
      const py = 117 * (1 - t) ** 2 + 2 * (y + 19) * t * (1 - t) + y * t ** 2;
      const r = 13 - 5 * t;
      ol(g, tone, ell(px - r * 0.64, py - 3, r, r * 0.33, 0.48), 2.2);
      ol(g, tone, ell(px + r * 0.64, py - 5, r, r * 0.33, -0.67), 2.2);
    }
    fl(g, tone, ell(x + 4, y + 4, 7, 3.3, -0.66));
  }
}, 91, 119);

const hollowLog = spec('faery:darkWood:hollowLog', 248, 128, (g) => {
  ol(g, '#76544f', (c) => {
    c.moveTo(26, 97);
    c.bezierCurveTo(11, 74, 22, 45, 54, 37);
    c.lineTo(152, 24);
    c.quadraticCurveTo(169, 18, 188, 8);
    c.lineTo(206, 17);
    c.lineTo(201, 32);
    c.bezierCurveTo(220, 41, 228, 78, 218, 101);
    c.quadraticCurveTo(151, 126, 26, 97);
    c.closePath();
  }, 4);
  for (const [x0, y0, x1, y1] of [[57, 52, 153, 41], [79, 78, 165, 67], [75, 93, 135, 93]]) {
    line(g, x0, y0, x1, y1, 4, '#503d46');
  }
  const moss = (c: Ctx2D) => {
    c.moveTo(33, 47);
    c.quadraticCurveTo(45, 30, 72, 34);
    c.quadraticCurveTo(82, 24, 106, 31);
    c.quadraticCurveTo(126, 23, 153, 31);
    c.quadraticCurveTo(125, 38, 106, 41);
    c.quadraticCurveTo(82, 51, 68, 44);
    c.quadraticCurveTo(50, 54, 33, 47);
    c.closePath();
  };
  ol(g, '#64866b', moss, 3);
  ol(g, '#b7815e', ell(199, 71, 31, 45, 0.18), 4);
  fl(g, '#482f3e', ell(202, 74, 20, 32, 0.11));
  fl(g, '#2e2737', ell(207, 72, 12, 24, 0.1));
}, 125, 113);

const breadcrumbs = spec('faery:darkWood:breadcrumbs', 130, 53, (g) => {
  for (const [x, y, size, tilt] of [[23, 29, 12, -0.08], [59, 20, 16, 0.24], [105, 31, 11, 0.13]]) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    ol(g, '#bd8149', (c) => {
      c.moveTo(-size, 3);
      c.quadraticCurveTo(-size, -size / 2, -size * 0.23, -size * 0.65);
      c.lineTo(size * 0.63, -size * 0.5);
      c.quadraticCurveTo(size * 1.13, -size / 5, size * 0.85, 4);
      c.quadraticCurveTo(0, 10, -size, 3);
      c.closePath();
    }, 2.8);
    fl(g, '#f1ce86', ell(-size * 0.1, -size * 0.2, size * 0.68, size * 0.25, 0.12));
    fl(g, '#ddaa57', ell(size * 0.28, 2, 2.7, 1.5));
    g.restore();
  }
}, 65, 35);

export const faeryDarkWoodArt = { forkedOak, fern, hollowLog, breadcrumbs } as const;
