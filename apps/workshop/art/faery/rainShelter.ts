import { fl, line, ol, spec, type Ctx2D } from '../../run/common/draw';

// Ground anchor under the open nook. Leave the space between the two stems transparent.
export const rainShelter = spec('faery:rainyWalk:shelter', 430, 410, (g) => {
  ol(g, '#94695a', (c) => {
    c.moveTo(59, 400);
    c.bezierCurveTo(86, 322, 78, 195, 148, 92);
    c.lineTo(179, 92);
    c.bezierCurveTo(117, 177, 111, 295, 102, 359);
    c.quadraticCurveTo(101, 384, 120, 400);
    c.quadraticCurveTo(89, 409, 59, 400);
    c.closePath();
  });
  ol(g, '#79574f', (c) => {
    c.moveTo(340, 400);
    c.bezierCurveTo(340, 309, 327, 210, 260, 123);
    c.lineTo(294, 111);
    c.bezierCurveTo(352, 178, 375, 297, 375, 373);
    c.quadraticCurveTo(378, 388, 396, 401);
    c.quadraticCurveTo(367, 408, 340, 400);
    c.closePath();
  });
  line(g, 79, 389, 98, 284, 5, '#b18568');
  line(g, 361, 382, 349, 289, 5, '#a67861');

  const leaf = (x: number, y: number, width: number, height: number, angle: number, fill: string, vein: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    ol(g, fill, (c) => {
      c.moveTo(0, 0);
      c.bezierCurveTo(width * 0.22, -height, width * 0.63, -height, width, 0);
      c.bezierCurveTo(width * 0.62, height * 0.48, width * 0.19, height * 0.58, 0, 0);
      c.closePath();
    }, 6);
    const midrib = (c: Ctx2D) => {
      c.moveTo(10, -2);
      c.quadraticCurveTo(width * 0.52, -height * 0.32, width - 13, -2);
    };
    g.beginPath();
    midrib(g);
    g.lineWidth = 4;
    g.strokeStyle = vein;
    g.stroke();
    line(g, width * 0.48, -height * 0.18, width * 0.6, -height * 0.52, 3, vein);
    line(g, width * 0.63, -height * 0.16, width * 0.76, height * 0.12, 3, vein);
    g.restore();
  };

  leaf(146, 110, 225, 102, -0.22, '#63a879', '#a1ce93');
  leaf(208, 117, 209, 84, 0.34, '#397b62', '#83b986');
  leaf(222, 98, 216, 91, 2.75, '#4d976b', '#a1ca89');
  leaf(135, 106, 219, 109, 0.12, '#83b96a', '#c1d99a');
  fl(g, '#d9ecc7', (c) => {
    c.moveTo(194, 65);
    c.quadraticCurveTo(225, 53, 249, 62);
    c.quadraticCurveTo(226, 61, 194, 65);
    c.closePath();
  });
}, 220, 401);
