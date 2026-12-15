import { circ, ell, fl, line, ol, spec } from '../../common/draw';

/** Baked storybook props for Mouse's Little Door. */
export function mouseTree() {
  return spec('faery:mouseDoor:tree', 674, 876, (g) => {
    g.translate(32, 48);
    const bark = g.createLinearGradient(70, 0, 540, 0);
    bark.addColorStop(0, '#80502f'); bark.addColorStop(0.48, '#bd8150'); bark.addColorStop(1, '#75442c');
    ol(g, bark, (c) => {
      c.moveTo(82, 817); c.quadraticCurveTo(136, 776, 134, 735);
      c.bezierCurveTo(148, 610, 98, 390, 160, 182);
      c.bezierCurveTo(197, 54, 288, 26, 356, 82); c.bezierCurveTo(488, 4, 562, 130, 528, 274);
      c.bezierCurveTo(584, 452, 500, 624, 531, 769);
      c.quadraticCurveTo(536, 795, 573, 814);
      c.quadraticCurveTo(523, 824, 447, 810);
      c.quadraticCurveTo(321, 837, 168, 811);
      c.quadraticCurveTo(110, 828, 82, 817); c.closePath();
    }, 11);
    for (const [x, y, h] of [[198, 206, 245], [434, 290, 212], [226, 575, 145], [472, 536, 176]]) {
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 30, y + h * .35, x + 20, y + h * .62, x - 8, y + h); g.strokeStyle = '#70452f'; g.lineWidth = 12; g.stroke();
    }
    // Friendly leafy crown, with room around the trunk so the little door stays the focus.
    for (const [x, y, rx, ry, color] of [
      [120, 87, 126, 76, '#6caa66'], [256, 43, 148, 79, '#83bd70'], [420, 83, 143, 78, '#5d9e62'],
      [528, 164, 85, 72, '#79b76a'], [64, 176, 81, 74, '#8bc875'],
    ] as [number, number, number, number, string][]) {
      ol(g, color, ell(x, y, rx, ry), 7);
    }
    g.beginPath();
    g.moveTo(217, 816); g.lineTo(217, 742);
    g.arc(305, 742, 88, Math.PI, 0);
    g.lineTo(393, 816);
    g.lineWidth = 15; g.strokeStyle = '#593c35'; g.stroke();
    g.lineWidth = 7; g.strokeStyle = '#daa462'; g.stroke();
  }, 337, 864);
}

export function mousePlug(size = 1) {
  const w = 158 * size, h = 162 * size;
  return spec(`faery:mouseDoor:plug:${size}`, w, h, (g) => {
    const wood = g.createLinearGradient(0, 0, w, h); wood.addColorStop(0, '#e4ad68'); wood.addColorStop(1, '#a9693f');
    ol(g, wood, (c) => { c.moveTo(w * .06, h); c.lineTo(w * .06, h * .48); c.arc(w * .5, h * .48, w * .44, Math.PI, 0); c.lineTo(w * .94, h); c.closePath(); }, 8);
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w * (.24 + i * .25), h * .35); g.lineTo(w * (.24 + i * .25), h * .91); g.strokeStyle = '#f3cb89'; g.lineWidth = 5; g.stroke(); }
    fl(g, '#73482f', circ(w * .72, h * .73, 7));
  }, w / 2, h);
}

export function mouseDoorway() {
  return spec('faery:mouseDoor:interior', 176, 160, (g) => {
    ol(g, '#382d35', (c) => { c.moveTo(9, 160); c.lineTo(9, 77); c.arc(88, 77, 79, Math.PI, 0); c.lineTo(167, 160); c.closePath(); }, 6);
    fl(g, '#76503f', ell(112, 116, 9, 5, -0.25));
    fl(g, '#d6a16d', ell(64, 129, 8, 5, 0.2));
  }, 88, 160);
}

export function littleMouse(wave = false) {
  const mouse = spec(`faery:mouseDoor:mouse:${wave}`, 140, 120, (g) => {
    g.beginPath(); g.moveTo(40, 99); g.quadraticCurveTo(5, 111, 10, 78); g.strokeStyle = '#b38388'; g.lineWidth = 7; g.stroke();
    ol(g, '#c6a7a0', (c) => { c.ellipse(67, 79, 48, 34, 0, 0, Math.PI * 2); }, 6);
    ol(g, '#d7b8b0', ell(48, 54, 20, 22, -0.25), 5);
    ol(g, '#d7b8b0', ell(88, 53, 20, 22, 0.25), 5);
    fl(g, '#f39aab', ell(48, 54, 11, 13, -.25)); fl(g, '#f39aab', ell(88, 53, 11, 13, .25));
    fl(g, '#fff', circ(85, 78, 11)); fl(g, '#243343', circ(89, 79, 5)); fl(g, '#e88791', circ(112, 91, 8));
    if (wave) {
      line(g, 99, 99, 119, 66, 13, '#593c46');
      line(g, 99, 99, 119, 66, 8, '#c6a7a0');
      ol(g, '#d7b8b0', circ(120, 64, 8), 3);
    } else line(g, 78, 98, 97, 103, 7, '#ae8984');
  }, 70, 120);
  if (wave) {
    mouse.finishPaint = (g) => {
      // The supplied sitting mouse keeps its face while the near paw waves.
      g.translate(-70, -120);
      ol(g, '#b89c85', (p) => {
        p.moveTo(81, 92); p.quadraticCurveTo(87, 84, 98, 82);
        p.quadraticCurveTo(104, 78, 109, 68); p.quadraticCurveTo(111, 61, 116, 62);
        p.quadraticCurveTo(123, 64, 119, 73); p.quadraticCurveTo(114, 86, 106, 92);
        p.quadraticCurveTo(95, 101, 86, 101); p.quadraticCurveTo(80, 99, 81, 92);
        p.closePath();
      }, 3.3);
      line(g, 95, 90, 107, 80, 2, '#e1c2a8');
    };
  }
  return mouse;
}
