import { ell, fl, line, ol, spec } from '../../run/common/draw';

const pumpkin = spec('faery:lateArt:pumpkin', 170, 150, (g) => {
  // Squat, ribbed pumpkin; the curled stem is the coach's recognizable crown.
  ol(g, '#d96625', (c) => {
    c.moveTo(85, 29);
    c.bezierCurveTo(52, 13, 18, 35, 17, 75);
    c.bezierCurveTo(15, 116, 43, 138, 85, 138);
    c.bezierCurveTo(127, 138, 155, 116, 153, 75);
    c.bezierCurveTo(152, 35, 118, 13, 85, 29);
    c.closePath();
  }, 5);
  ol(g, '#f28a2f', ell(85, 78, 27, 57), 3.5);
  ol(g, '#e97928', ell(50, 78, 27, 53, -0.08), 3.5);
  ol(g, '#ef8129', ell(120, 78, 27, 53, 0.08), 3.5);
  fl(g, '#ffad43', ell(81, 45, 16, 8, -0.14));
  line(g, 54, 42, 47, 108, 3, '#c95e23');
  line(g, 116, 42, 123, 108, 3, '#c95e23');
  ol(g, '#5c783f', (c) => {
    c.moveTo(77, 28);
    c.quadraticCurveTo(77, 15, 87, 13);
    c.quadraticCurveTo(101, 12, 100, 2);
    c.quadraticCurveTo(114, 8, 103, 20);
    c.quadraticCurveTo(96, 27, 92, 31);
    c.closePath();
  }, 3.5);
  line(g, 86, 28, 89, 18, 2.5, '#91a64d');
}, 85, 142);

const coach = spec('faery:lateArt:coach', 358, 240, (g) => {
  // Rich orange coach body echoes the same ribbed pumpkin and curled green crown.
  ol(g, '#b86b39', (c) => {
    c.moveTo(36, 157);
    c.quadraticCurveTo(36, 128, 63, 111);
    c.bezierCurveTo(79, 68, 119, 47, 184, 46);
    c.bezierCurveTo(251, 45, 295, 75, 315, 119);
    c.quadraticCurveTo(331, 128, 330, 158);
    c.lineTo(309, 175);
    c.lineTo(58, 175);
    c.closePath();
  }, 6);
  ol(g, '#e87527', (c) => {
    c.moveTo(51, 151);
    c.quadraticCurveTo(52, 119, 78, 101);
    c.bezierCurveTo(91, 70, 129, 55, 184, 55);
    c.bezierCurveTo(240, 54, 280, 77, 299, 113);
    c.quadraticCurveTo(309, 132, 305, 153);
    c.quadraticCurveTo(185, 165, 51, 151);
    c.closePath();
  }, 4.5);
  // Broad curved ribs with lighter pumpkin-orange faces.
  for (const [x, y, rx, ry, a] of [[105, 112, 25, 51, -0.14], [150, 105, 27, 54, -0.05], [205, 105, 27, 54, 0.05], [252, 112, 25, 51, 0.14]] as const) {
    ol(g, '#f28a2f', ell(x, y, rx, ry, a), 3.2);
    fl(g, '#ffad43', ell(x - 6, y - 23, 9, 4, a));
  }
  // High side window, framed in cream gold with a clean dark-blue glass.
  ol(g, '#ffd36c', (c) => {
    c.moveTo(137, 65);
    c.quadraticCurveTo(181, 53, 225, 67);
    c.lineTo(236, 103);
    c.quadraticCurveTo(186, 92, 131, 104);
    c.closePath();
  }, 4);
  ol(g, '#78c9dc', (c) => {
    c.moveTo(144, 70);
    c.quadraticCurveTo(182, 61, 218, 71);
    c.lineTo(226, 94);
    c.quadraticCurveTo(184, 86, 139, 96);
    c.closePath();
  }, 2.5);
  line(g, 183, 67, 183, 90, 2, '#fff0bc');
  // Small curled green stem ornament, matching the standalone pumpkin.
  ol(g, '#5c783f', (c) => {
    c.moveTo(177, 52);
    c.quadraticCurveTo(174, 36, 183, 30);
    c.quadraticCurveTo(197, 27, 192, 17);
    c.quadraticCurveTo(208, 22, 197, 37);
    c.quadraticCurveTo(190, 43, 190, 54);
    c.closePath();
  }, 3.5);
  line(g, 184, 49, 190, 35, 2, '#91a64d');
  // Gold trim and seat rail.
  line(g, 54, 153, 304, 153, 4, '#ffd36c');
  line(g, 67, 172, 294, 172, 5, '#8b4d39');
  ol(g, '#c98a4b', ell(89, 191, 31, 31), 5);
  ol(g, '#d89b52', ell(267, 191, 31, 31), 5);
  for (const x of [89, 267]) {
    ol(g, '#f5c56c', ell(x, 191, 19, 19), 3);
    fl(g, '#7f503d', ell(x, 191, 5, 5));
    for (const [dx, dy] of [[0, -12], [12, 0], [0, 12], [-12, 0]]) line(g, x, 191, x + dx, 191 + dy, 2.4, '#9a6230');
  }
  // Slim front footboard and harness to the right-facing team.
  ol(g, '#b87942', (c) => {
    c.moveTo(301, 139); c.lineTo(342, 145); c.lineTo(348, 153); c.lineTo(307, 151); c.closePath();
  }, 3);
  line(g, 317, 124, 338, 141, 4, '#8b4d39');
}, 179, 232);

const spinningWheel = spec('faery:lateArt:spinningWheel', 216, 248, (g) => {
  // Stable tripod and tall frame hold a clearly readable, spoked spinning wheel.
  ol(g, '#b77943', (c) => {
    c.moveTo(48, 229); c.lineTo(82, 140); c.lineTo(95, 145); c.lineTo(76, 232); c.closePath();
  }, 4);
  ol(g, '#9d633e', (c) => {
    c.moveTo(158, 229); c.lineTo(128, 139); c.lineTo(115, 143); c.lineTo(139, 232); c.closePath();
  }, 4);
  ol(g, '#c58a4c', (c) => {
    c.moveTo(33, 232); c.quadraticCurveTo(103, 224, 177, 232);
    c.lineTo(175, 240); c.quadraticCurveTo(101, 236, 34, 240); c.closePath();
  }, 3.5);
  line(g, 77, 75, 142, 75, 7, '#765146');
  line(g, 80, 75, 79, 169, 5, '#c58a4c');
  line(g, 140, 75, 140, 169, 5, '#c58a4c');
  // Wheel rim and hub.
  ol(g, '#d89b52', ell(109, 151, 53, 53), 6);
  ol(g, '#f0bf69', ell(109, 151, 43, 43), 3);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    line(g, 109, 151, 109 + Math.cos(a) * 42, 151 + Math.sin(a) * 42, 4, '#a66a3b');
  }
  ol(g, '#ba7841', ell(109, 151, 10, 10), 3);
  fl(g, '#f5d080', ell(106, 148, 3, 3));
  // Upright spindle and a small flax bobbin with gold thread.
  ol(g, '#e0ad61', (c) => {
    c.moveTo(185, 59); c.lineTo(190, 173); c.lineTo(198, 173); c.lineTo(195, 59); c.closePath();
  }, 3);
  ol(g, '#c58a4c', ell(191, 82, 17, 9, 0.1), 3);
  ol(g, '#e5b657', ell(191, 129, 14, 39), 3);
  fl(g, '#ffe29a', ell(188, 118, 6, 25));
  line(g, 152, 67, 187, 82, 2.5, '#e8c66c');
  line(g, 191, 92, 191, 101, 2.3, '#f7d779');
  // Wood crossbar and subtle carving.
  line(g, 68, 79, 150, 79, 4, '#80533d');
  line(g, 62, 218, 154, 218, 3, '#9a6230');
}, 108, 240);

const straw = spec('faery:lateArt:straw', 132, 80, (g) => {
  // Loose bundle with individually readable fibres and tied center.
  const strands = [
    [14, 52, 38, 23], [17, 57, 51, 18], [22, 60, 69, 21], [18, 61, 91, 27],
    [24, 62, 116, 31], [14, 51, 122, 46], [20, 58, 106, 54], [29, 61, 74, 40],
    [31, 57, 48, 44], [22, 53, 59, 31], [34, 60, 94, 39], [27, 57, 116, 58],
  ] as const;
  for (let i = 0; i < strands.length; i++) {
    const [x0, y0, x1, y1] = strands[i];
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 - 16 + (i % 3) * 3, x1, y1);
    g.strokeStyle = i % 3 === 0 ? '#d19d35' : '#f2cf5a'; g.lineWidth = 7; g.lineCap = 'round'; g.stroke();
    line(g, x0, y0, x1, y1, 2, '#fff0a0');
  }
  ol(g, '#bd7a35', (c) => {
    c.moveTo(54, 43); c.quadraticCurveTo(73, 36, 83, 46); c.lineTo(80, 58);
    c.quadraticCurveTo(65, 54, 51, 55); c.closePath();
  }, 2.5);
  line(g, 57, 46, 79, 52, 2, '#f0bd52');
}, 66, 68);

const gold = spec('faery:lateArt:gold', 132, 80, (g) => {
  // A compact, unmistakable nugget pile with bright facets and a few glints.
  ol(g, '#c88417', (c) => {
    c.moveTo(20, 59); c.lineTo(29, 41); c.lineTo(48, 36); c.lineTo(60, 43);
    c.lineTo(76, 34); c.lineTo(100, 39); c.lineTo(115, 54); c.lineTo(108, 65);
    c.lineTo(31, 67); c.closePath();
  }, 4);
  ol(g, '#e3a925', (c) => {
    c.moveTo(24, 55); c.lineTo(33, 43); c.lineTo(49, 40); c.lineTo(58, 47);
    c.lineTo(72, 39); c.lineTo(94, 43); c.lineTo(108, 55); c.lineTo(102, 61); c.lineTo(34, 62); c.closePath();
  }, 2.5);
  fl(g, '#ffdc58', (c) => {
    c.moveTo(35, 45); c.lineTo(49, 42); c.lineTo(56, 48); c.lineTo(45, 54); c.closePath();
  });
  fl(g, '#fff08a', (c) => {
    c.moveTo(74, 42); c.lineTo(92, 45); c.lineTo(98, 53); c.lineTo(79, 51); c.closePath();
  });
  line(g, 31, 57, 44, 56, 2, '#fff1a1');
  // Tiny floating sparkle emphasizes the transformation reward.
  ol(g, '#f5c63d', (c) => {
    c.moveTo(104, 24); c.lineTo(108, 33); c.lineTo(117, 36); c.lineTo(108, 39);
    c.lineTo(104, 48); c.lineTo(101, 39); c.lineTo(92, 36); c.lineTo(101, 33); c.closePath();
  }, 2);
  fl(g, '#fff6bd', ell(103, 35, 2, 7));
}, 66, 68);

export const faeryMagicArt = { pumpkin, coach, spinningWheel, straw, gold } as const;
