import { circ, ell, fl, line, ol, poly, rr, spec } from '../../run/common/draw';

const iceEdge = '#52618f';

const towerLedge = spec('faery:newStory:towerLedge', 205, 96, (g) => {
  // Low, broad slate shelf that can sit against the existing stone tower.
  ol(g, '#66738e', poly([[14, 54], [190, 54], [198, 73], [7, 73]]), 5);
  ol(g, '#929db1', poly([[8, 49], [33, 39], [181, 39], [197, 51], [190, 63], [16, 63]]), 5);
  fl(g, '#c2cad5', poly([[26, 45], [84, 43], [75, 49], [18, 53]]));
  line(g, 25, 57, 77, 57, 2.5, '#74819a');
  line(g, 103, 53, 145, 53, 2.5, '#74819a');
  line(g, 116, 65, 163, 65, 2.5, '#53617c');
  line(g, 35, 46, 63, 43, 2, '#e1e4e8');
  line(g, 88, 46, 105, 44, 2, '#b8c2d1');
  line(g, 152, 45, 177, 49, 2, '#cdd4df');
  fl(g, '#dce2e8', ell(26, 57, 3, 2));
  fl(g, '#dce2e8', ell(184, 53, 3, 2));
  ol(g, '#7a879e', poly([[21, 72], [183, 72], [177, 86], [29, 86]]), 4);
  fl(g, '#aeb9ca', poly([[31, 76], [78, 76], [72, 81], [34, 81]]));
}, 102, 87);

const escapeLadder = spec('faery:newStory:escapeLadder', 108, 354, (g) => {
  // Two friendly rope rails, separated by open air; rungs are widely spaced.
  const rope = (x: number) => {
    ol(g, '#815a4c', (p) => {
      p.moveTo(x, 20); p.bezierCurveTo(x - 6, 102, x + 7, 177, x, 254);
      p.bezierCurveTo(x - 5, 295, x + 4, 321, x, 337);
    }, 8);
    line(g, x - 1, 30, x - 1, 105, 2.5, '#d5a47c');
    line(g, x + 1, 198, x + 1, 244, 2.5, '#d5a47c');
  };
  rope(24); rope(84);
  for (const [y, tilt] of [[51, -2], [105, 2], [159, -1], [213, 2], [267, -2], [319, 1]] as const) {
    g.save();
    g.translate(54, y);
    g.rotate(tilt * Math.PI / 180);
    ol(g, '#765044', rr(-34, -6, 68, 12, 5), 3.5);
    fl(g, '#cb956d', rr(-28, -3, 55, 4, 2));
    g.restore();
  }
  // Small wraps bind the rungs to the ropes while keeping each opening clear.
  for (const y of [51, 105, 159, 213, 267, 319]) {
    line(g, 25, y - 8, 29, y - 4, 2.2, '#e4b68b');
    line(g, 79, y - 4, 83, y - 8, 2.2, '#e4b68b');
  }
  ol(g, '#a77555', ell(24, 18, 11, 8, -0.12), 3);
  ol(g, '#a77555', ell(84, 18, 11, 8, 0.12), 3);
}, 54, 342);

const iceWall = spec('faery:newStory:iceWall', 188, 174, (g) => {
  // Repeatable, flat-ended block with interlocking-looking crystalline tips.
  ol(g, iceEdge, (p) => {
    p.moveTo(10, 151); p.lineTo(10, 71); p.lineTo(38, 49); p.lineTo(57, 55);
    p.lineTo(81, 20); p.lineTo(101, 54); p.lineTo(126, 43); p.lineTo(145, 63);
    p.lineTo(177, 65); p.lineTo(177, 151); p.closePath();
  }, 5);
  fl(g, '#84c8df', poly([[17, 145], [17, 75], [40, 57], [57, 65], [80, 28], [80, 145]]));
  fl(g, '#64aacd', poly([[85, 145], [85, 62], [101, 63], [125, 51], [143, 71], [171, 72], [171, 145]]));
  line(g, 19, 106, 80, 106, 3, '#b8f0f1');
  line(g, 88, 117, 169, 117, 3, '#9ce0e8');
  line(g, 80, 34, 80, 101, 3, '#dcffff');
  line(g, 101, 68, 119, 91, 3, '#c3f2fa');
  line(g, 29, 82, 48, 68, 2, '#e0ffff');
  line(g, 132, 67, 146, 78, 2, '#c8f5fa');
  line(g, 31, 129, 62, 129, 2, '#8bd0e1');
  line(g, 119, 136, 157, 136, 2, '#82c5db');
  fl(g, '#d9fbff', circ(47, 61, 3));
  fl(g, '#b9f2f6', circ(149, 69, 3));
  ol(g, '#6480a8', poly([[7, 146], [181, 146], [179, 161], [9, 161]]), 4);
  fl(g, '#a7dbe5', poly([[21, 151], [78, 151], [71, 156], [19, 156]]));
}, 94, 164);

const iceTurret = spec('faery:newStory:iceTurret', 132, 270, (g) => {
  ol(g, iceEdge, poly([[21, 250], [24, 116], [32, 92], [100, 92], [108, 116], [111, 250]]), 5);
  fl(g, '#78bad5', poly([[30, 240], [32, 119], [40, 103], [64, 103], [64, 242]]));
  fl(g, '#60a5c9', poly([[69, 242], [69, 103], [95, 103], [101, 120], [104, 240]]));
  // Tall faceted crown and a small mint crystal finial.
  ol(g, '#52618f', poly([[12, 107], [29, 79], [39, 33], [65, 8], [94, 35], [105, 79], [120, 107], [99, 117], [33, 117]]), 5);
  fl(g, '#a8e0e8', poly([[22, 103], [40, 81], [45, 42], [63, 19], [63, 105]]));
  fl(g, '#73bdd8', poly([[69, 105], [69, 19], [89, 43], [99, 82], [112, 103], [96, 110]]));
  line(g, 65, 19, 65, 93, 3, '#e0ffff');
  line(g, 41, 116, 52, 116, 2, '#c6f0f3');
  line(g, 79, 116, 95, 116, 2, '#9cdeeb');
  line(g, 37, 139, 37, 178, 2, '#8ac9dd');
  line(g, 98, 140, 98, 176, 2, '#82c0d8');
  fl(g, '#d8fcff', circ(43, 76, 3));
  fl(g, '#c8f7fa', circ(91, 80, 3));
  ol(g, '#4f608b', (p) => {
    p.moveTo(49, 248); p.lineTo(49, 195); p.quadraticCurveTo(65, 168, 82, 195); p.lineTo(82, 248); p.closePath();
  }, 4);
  fl(g, '#313c68', (p) => {
    p.moveTo(56, 244); p.lineTo(56, 198); p.quadraticCurveTo(65, 181, 75, 198); p.lineTo(75, 244); p.closePath();
  });
  ol(g, '#52618f', poly([[14, 241], [118, 241], [123, 260], [9, 260]]), 5);
  fl(g, '#9ed5e2', poly([[22, 247], [56, 247], [51, 252], [20, 252]]));
}, 66, 261);

const iceGate = spec('faery:newStory:iceGate', 235, 210, (g) => {
  const opening = (p: CanvasRenderingContext2D) => {
    p.moveTo(76, 188); p.lineTo(76, 110);
    p.quadraticCurveTo(77, 75, 117, 75); p.quadraticCurveTo(157, 75, 158, 110);
    p.lineTo(158, 188); p.closePath();
  };
  // Thick crystalline arch surrounds a broad actual transparent walkway.
  ol(g, iceEdge, (p) => {
    p.moveTo(15, 190); p.lineTo(15, 79); p.lineTo(36, 58); p.lineTo(56, 68);
    p.lineTo(78, 31); p.lineTo(98, 64); p.lineTo(117, 16); p.lineTo(139, 63);
    p.lineTo(162, 36); p.lineTo(180, 68); p.lineTo(203, 58); p.lineTo(220, 81);
    p.lineTo(220, 190); p.lineTo(158, 190); p.lineTo(158, 110);
    p.quadraticCurveTo(157, 75, 117, 75); p.quadraticCurveTo(77, 75, 76, 110);
    p.lineTo(76, 190); p.closePath();
  }, 5);
  fl(g, '#7ec2dc', poly([[22, 183], [22, 82], [39, 67], [56, 77], [78, 40], [78, 94], [69, 111], [69, 184]]));
  fl(g, '#65afd1', poly([[164, 93], [164, 44], [180, 77], [202, 67], [213, 83], [213, 184], [164, 184]]));
  // Knock out the center after painting, so the walking aperture stays clear.
  g.save();
  g.globalCompositeOperation = 'destination-out';
  fl(g, '#000000', opening);
  g.restore();
  // Bright inner edge and crystalline glints frame the opening without crossing it.
  line(g, 27, 119, 27, 171, 3, '#c7f4f5');
  line(g, 205, 119, 205, 170, 3, '#b0e8ef');
  line(g, 117, 25, 117, 65, 3, '#edffff');
  line(g, 40, 91, 53, 97, 2, '#baf0f3');
  line(g, 184, 94, 198, 88, 2, '#baf0f3');
  fl(g, '#ddffff', circ(52, 72, 3));
  fl(g, '#d6fbff', circ(187, 73, 3));
  line(g, 32, 175, 57, 175, 2, '#9cdae5');
  line(g, 178, 175, 204, 175, 2, '#93d5e3');
  ol(g, '#52618f', poly([[8, 184], [227, 184], [222, 200], [13, 200]]), 4);
  fl(g, '#a7dce7', poly([[25, 190], [68, 190], [63, 195], [23, 195]]));
}, 117, 201);

export const faeryNewStructures = { towerLedge, escapeLadder, iceWall, iceTurret, iceGate } as const;
