import { circ, ell, fl, line, ol, poly, rr, spec } from '../../run/common/draw';

export const gingerbreadHouse = spec('birthday:gingerbread-house', 420, 384, (g) => {
  const cookie = g.createLinearGradient(80, 126, 340, 355);
  cookie.addColorStop(0, '#bf744a');
  cookie.addColorStop(1, '#8d442c');
  ol(g, cookie, rr(56, 127, 308, 241, 18), 6);
  ol(g, '#ad6750', rr(292, 43, 44, 111, 8), 5);
  ol(g, '#fff4de', rr(285, 36, 58, 24, 9), 4);
  ol(g, '#884352', poly([[20, 158], [198, 22], [222, 22], [400, 158], [387, 174], [33, 174]]), 6);
  ol(g, '#fff5de', (c) => {
    c.moveTo(19, 158); c.lineTo(199, 20); c.quadraticCurveTo(210, 10, 221, 20); c.lineTo(401, 157);
    c.quadraticCurveTo(413, 171, 396, 182);
    for (let x = 390; x > 35; x -= 34) c.quadraticCurveTo(x - 17, 209, x - 34, 182);
    c.lineTo(26, 182); c.quadraticCurveTo(7, 174, 19, 158); c.closePath();
  }, 5);
  const candy = ['#e46b7e', '#82bba2', '#e5b45d', '#b977aa'];
  for (let i = 0; i < 10; i++) {
    const x = 46 + i * 36;
    ol(g, candy[i % candy.length], circ(x, 162, 10), 2);
    fl(g, '#fff0de', ell(x - 3, 158, 3, 2));
  }
  for (const x of [109, 311]) {
    ol(g, '#fff4dc', rr(x - 31, 230, 62, 66, 14), 4);
    ol(g, '#ffcf78', rr(x - 22, 239, 44, 48, 10), 3);
    line(g, x, 241, x, 285, 4, '#aa6542');
    line(g, x - 20, 263, x + 20, 263, 4, '#aa6542');
  }
  ol(g, '#fff2d6', rr(159, 219, 102, 148, 42), 5);
  ol(g, '#7b4145', rr(171, 230, 78, 136, 33), 5);
  line(g, 196, 249, 196, 351, 3, '#a96660');
  line(g, 220, 244, 220, 351, 3, '#a96660');
  ol(g, '#eabc71', circ(229, 304, 7), 3);
  for (const x of [54, 366]) {
    line(g, x, 357, x, 314, 9, '#fff2d6');
    ol(g, '#da5c73', circ(x, 301, 21), 4);
    g.beginPath(); g.arc(x, 300, 12, -1.1, 4.3); g.strokeStyle = '#ffe7df'; g.lineWidth = 5; g.stroke();
  }
}, 210, 368);

export const woodlandBed = spec('birthday:woodland-bed', 351, 146, (g) => {
  const velvet = g.createLinearGradient(86, 61, 260, 119);
  velvet.addColorStop(0, '#99b792');
  velvet.addColorStop(1, '#648664');
  ol(g, '#6d4935', rr(16, 44, 24, 91, 8), 4);
  ol(g, '#6d4935', rr(308, 72, 24, 63, 8), 4);
  ol(g, '#b78a5b', rr(20, 92, 315, 27, 10), 5);
  ol(g, '#fff0cf', ell(81, 70, 52, 20, 0.1), 4);
  ol(g, velvet, rr(98, 63, 233, 44, 20), 4);
  for (let x = 125; x < 313; x += 29) {
    line(g, x, 72, x + 17, 100, 2, '#b1c59c');
    line(g, x + 17, 72, x, 100, 2, '#79966f');
  }
  ol(g, '#e7bf83', circ(28, 43, 10), 4);
  ol(g, '#e7bf83', circ(320, 67, 10), 4);
}, 175, 132);

function roseDisplay(lit: boolean) {
  return spec('birthday:rose-display:' + lit, 185, 267, (g) => {
    ol(g, '#6d404e', rr(33, 202, 119, 38, 11), 5);
    ol(g, '#b88364', rr(21, 232, 143, 22, 7), 5);
    ol(g, '#ddb782', ell(92, 204, 60, 13), 5);
    const glass = g.createLinearGradient(35, 66, 149, 170);
    glass.addColorStop(0, lit ? '#fff2c353' : '#a6cce15c');
    glass.addColorStop(1, '#e5e4ff28');
    ol(g, glass, (c) => {
      c.moveTo(40, 200); c.lineTo(40, 88); c.bezierCurveTo(40, 23, 145, 23, 145, 88);
      c.lineTo(145, 200); c.quadraticCurveTo(91, 222, 40, 200); c.closePath();
    }, 4);
    g.beginPath(); g.ellipse(61, 90, 8, 35, 0.18, Math.PI / 2, Math.PI * 1.5);
    g.strokeStyle = '#fff6e3bd'; g.lineWidth = 5; g.stroke();
    line(g, 92, 110, 92, 179, 6, '#486b53');
    fl(g, '#7db06a', ell(83, 151, 16, 6, 0.52));
    fl(g, '#6b9a61', ell(103, 139, 16, 6, -0.58));
    ol(g, lit ? '#ef697c' : '#aa475e', ell(93, 103, 23, 18, -0.1), 4);
    fl(g, lit ? '#ffb0a4' : '#d77684', ell(88, 99, 11, 7, -0.46));
    if (!lit) fl(g, '#b44a62', ell(112, 191, 10, 5, 0.25));
  }, 92, 253);
}

export const enchantedRose = roseDisplay(false);
export const awakenedRose = roseDisplay(true);

export const goldenEgg = spec('birthday:golden-egg', 90, 103, (g) => {
  const gold = g.createLinearGradient(23, 27, 59, 77);
  gold.addColorStop(0, '#fff0a7');
  gold.addColorStop(1, '#dc9247');
  ol(g, gold, (c) => {
    c.moveTo(45, 9); c.bezierCurveTo(63, 9, 76, 49, 76, 67);
    c.bezierCurveTo(76, 101, 14, 101, 14, 67); c.bezierCurveTo(14, 49, 27, 9, 45, 9); c.closePath();
  }, 5);
  fl(g, '#fff8d7', ell(33, 43, 8, 19, 0.22));
}, 45, 95);

export const gingerbreadChair = spec('birthday:gingerbread-chair', 185, 228, (g) => {
  ol(g, '#794537', rr(31, 129, 21, 86, 6), 4);
  ol(g, '#794537', rr(131, 129, 21, 86, 6), 4);
  ol(g, '#8a4b53', rr(33, 17, 120, 156, 35), 5);
  ol(g, '#bd6970', rr(48, 34, 90, 122, 29), 4);
  ol(g, '#d28880', rr(26, 131, 136, 42, 14), 4);
  ol(g, '#955342', rr(15, 111, 26, 60, 12), 4);
  ol(g, '#955342', rr(146, 111, 26, 60, 12), 4);
  for (const x of [70, 113]) for (const y of [66, 101]) fl(g, '#e1a098', circ(x, y, 4));
}, 92, 214);

function candyDoor(open: boolean) {
  return spec('birthday:candy-door:' + open, 224, 300, (g) => {
    ol(g, '#9b6049', rr(24, 21, 176, 266, 62), 6);
    ol(g, '#fff0d2', rr(34, 28, 157, 257, 54), 4);
    ol(g, open ? '#54384b' : '#986252', rr(48, 43, 130, 242, 45), 5);
    if (open) {
      fl(g, '#eab46b8c', poly([[52, 280], [172, 280], [196, 297], [28, 297]]));
      ol(g, '#9a5d4d', poly([[48, 78], [87, 60], [87, 251], [48, 281]]), 4);
      fl(g, '#e6bf7a', circ(79, 172, 4));
    } else {
      for (const x of [67, 91, 115, 139, 163]) line(g, x, 86, x, 275, 3, '#b57d61');
      g.beginPath(); g.arc(149, 168, 10, Math.PI, 0); g.lineWidth = 5; g.strokeStyle = '#eac584'; g.stroke();
      ol(g, '#d5a452', rr(132, 166, 33, 28, 7), 4);
      fl(g, '#634735', circ(149, 177, 4));
    }
    for (const y of [112, 150, 188, 226, 264]) {
      line(g, 38, y, 48, y - 7, 5, '#d85d70');
      line(g, 178, y, 187, y - 7, 5, '#d85d70');
    }
  }, 112, 284);
}

export const lockedCandyDoor = candyDoor(false);
export const openedCandyDoor = candyDoor(true);

export const coralArch = spec('birthday:coral-arch', 340, 267, (g) => {
  ol(g, '#726f9c', (c) => {
    c.moveTo(30, 255); c.bezierCurveTo(19, 154, 47, 82, 92, 47);
    c.bezierCurveTo(133, 9, 195, 4, 242, 35); c.bezierCurveTo(306, 75, 325, 155, 309, 253);
    c.lineTo(264, 254); c.bezierCurveTo(274, 175, 249, 108, 218, 86);
    c.bezierCurveTo(188, 62, 147, 65, 117, 87); c.bezierCurveTo(83, 115, 70, 174, 77, 254); c.closePath();
  }, 5);
  for (const [x, y] of [[57, 183], [60, 150], [86, 90], [115, 54], [159, 40], [207, 46], [250, 71], [282, 123], [292, 173]]) {
    fl(g, '#a5a8ca', ell(x, y, 9, 15, 0.38));
  }
  for (const x of [44, 292]) {
    line(g, x, 251, x - 7, 207, 12, '#bf7897');
    line(g, x, 245, x + 18, 218, 9, '#e396aa');
    line(g, x - 2, 231, x - 24, 220, 8, '#d17a9f');
  }
}, 170, 254);
