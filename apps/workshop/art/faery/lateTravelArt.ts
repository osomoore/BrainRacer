/** Late travel props for the Faery Tale Tower voting board. Each image is
 * independent so reviewers can compare its silhouette without scene dressing. */
import { circ, ell, fl, line, ol, poly, rr, spec } from '../../run/common/draw';

const ink = '#202342';

const tower = spec('faery:lateArt:tower', 282, 555, (g) => {
  // Broad stone foot and a gently tapering round tower.
  ol(g, '#7f91a8', (p) => {
    p.moveTo(43, 535); p.lineTo(53, 208); p.quadraticCurveTo(58, 147, 93, 127);
    p.quadraticCurveTo(141, 101, 189, 127); p.quadraticCurveTo(224, 147, 229, 208);
    p.lineTo(239, 535); p.closePath();
  }, 7);
  ol(g, '#697c96', poly([[29, 535], [253, 535], [260, 553], [22, 553]]), 6);
  // Keep the roof taller than the window so the tower reads above the lane.
  ol(g, '#66769b', (p) => {
    p.moveTo(29, 160);
    p.bezierCurveTo(66, 130, 111, 83, 140, 34);
    p.bezierCurveTo(174, 91, 210, 132, 253, 160);
    p.quadraticCurveTo(142, 184, 29, 160);
    p.closePath();
  }, 6);
  fl(g, '#8998b7', (p) => {
    p.moveTo(55, 153);
    p.quadraticCurveTo(103, 104, 139, 48);
    p.quadraticCurveTo(127, 103, 105, 162);
    p.closePath();
  });
  ol(g, '#d6ab70', circ(140, 31, 9), 3);
  ol(g, '#5d7190', (p) => {
    p.moveTo(38, 159); p.quadraticCurveTo(141, 115, 244, 159);
    p.lineTo(255, 179); p.quadraticCurveTo(142, 145, 27, 179); p.closePath();
  }, 6);
  fl(g, '#a9b6c8', (p) => {
    p.moveTo(54, 207); p.quadraticCurveTo(58, 160, 91, 142);
    p.lineTo(102, 531); p.lineTo(49, 531); p.closePath();
  });
  // One unmistakable tall arched window, warm and welcoming.
  ol(g, '#3f496d', (p) => {
    p.moveTo(105, 310); p.lineTo(105, 247); p.quadraticCurveTo(106, 211, 141, 207);
    p.quadraticCurveTo(177, 211, 177, 247); p.lineTo(177, 310); p.closePath();
  }, 6);
  ol(g, '#ffe09a', (p) => {
    p.moveTo(116, 299); p.lineTo(116, 248); p.quadraticCurveTo(117, 222, 141, 219);
    p.quadraticCurveTo(165, 222, 166, 248); p.lineTo(166, 299); p.closePath();
  }, 3);
  line(g, 141, 221, 141, 299, 4, '#fff2c2');
  line(g, 117, 265, 165, 265, 4, '#fff2c2');
  // Small masonry seams keep the tower readable without cluttering it.
  for (const [x, y, w] of [[70, 354, 39], [171, 365, 41], [90, 426, 43], [154, 472, 47]] as const) {
    line(g, x, y, x + w, y + 2, 3, '#65758d');
  }
  fl(g, '#d5dfed', (p) => {
    p.moveTo(72, 189); p.quadraticCurveTo(81, 157, 108, 149);
    p.lineTo(103, 159); p.quadraticCurveTo(82, 169, 77, 194); p.closePath();
  });
});

const bridge = spec('faery:lateArt:bridge', 390, 165, (g) => {
  // A stout arched wooden span, rising over a clear open gap.
  ol(g, '#9a6339', (p) => {
    p.moveTo(17, 77); p.quadraticCurveTo(194, 4, 373, 77);
    p.lineTo(373, 111); p.quadraticCurveTo(194, 44, 17, 111); p.closePath();
  }, 7);
  ol(g, '#d79a53', (p) => {
    p.moveTo(18, 68); p.quadraticCurveTo(194, -2, 372, 68);
    p.lineTo(372, 87); p.quadraticCurveTo(194, 22, 18, 87); p.closePath();
  }, 6);
  // Short rails follow the arch; posts are deliberately chunky at this scale.
  ol(g, '#8b5737', (p) => {
    p.moveTo(25, 44); p.quadraticCurveTo(194, -19, 365, 44);
    p.lineTo(365, 59); p.quadraticCurveTo(194, 1, 25, 59); p.closePath();
  }, 5);
  for (const [x, y] of [[42, 52], [91, 35], [144, 24], [194, 21], [244, 26], [297, 38], [348, 54]] as const) {
    const foot = y + 27;
    ol(g, '#b97842', rr(x - 5, y, 11, foot - y, 4), 3);
  }
  // Slat marks and warm highlights make the deck read as wood.
  for (const x of [48, 88, 128, 168, 208, 248, 288, 328]) {
    line(g, x, 64 + Math.abs(194 - x) * 0.16, x + 2, 81 + Math.abs(194 - x) * 0.12, 3, '#efbd75');
  }
  line(g, 38, 98, 67, 89, 3, '#e9b46e');
  line(g, 323, 89, 352, 99, 3, '#e9b46e');
});

function drawTroll(g: CanvasRenderingContext2D, aside: boolean): void {
  // Round, low, soft-shaped guardian with an open friendly expression.
  ol(g, '#625848', ell(aside ? 42 : 54, 200, 21, 10, -0.07), 3.6);
  ol(g, '#625848', ell(aside ? 146 : 133, aside ? 196 : 200, 21, 10, -0.04), 3.6);
  ol(g, '#779b70', (p) => {
    p.moveTo(28, 198); p.quadraticCurveTo(20, 171, 33, 148);
    p.quadraticCurveTo(17, 128, 25, 106); p.quadraticCurveTo(29, 86, 49, 78);
    p.quadraticCurveTo(49, 46, 74, 32); p.quadraticCurveTo(90, 20, 107, 34);
    p.quadraticCurveTo(132, 21, 151, 43); p.quadraticCurveTo(170, 60, 161, 84);
    p.quadraticCurveTo(181, 102, 167, 128); p.quadraticCurveTo(175, 160, 155, 179);
    p.quadraticCurveTo(139, 201, 111, 199); p.quadraticCurveTo(66, 210, 28, 198); p.closePath();
  }, 6);
  // Broad cheek and muzzle face toward the right.
  ol(g, '#a7c68e', ell(110, 116, 51, 53, -0.08), 4);
  fl(g, '#bad39a', ell(125, 132, 31, 21, -0.05));
  // One large visible eye and a smaller far eye sell the three-quarter side view.
  fl(g, '#fff5d9', circ(125, 87, 13));
  fl(g, ink, circ(130, 89, 5));
  fl(g, '#fff5d9', circ(91, 91, 9));
  fl(g, ink, circ(95, 93, 4));
  fl(g, '#d18a78', ell(155, 119, 8, 6));
  g.beginPath();
  g.moveTo(113, 143);
  g.quadraticCurveTo(124, 156, 139, 144);
  g.strokeStyle = '#49684f';
  g.lineWidth = 3.6;
  g.stroke();
  ol(g, '#84694f', (p) => {
    p.moveTo(45, 158); p.quadraticCurveTo(69, 150, 83, 162);
    p.lineTo(93, 173); p.quadraticCurveTo(128, 167, 156, 158);
    p.lineTo(153, 192); p.quadraticCurveTo(90, 206, 44, 189); p.closePath();
  }, 3.6);
  line(g, 66, 184, 136, 186, 3, '#b19568');
  ol(g, '#8daf79', ell(48, 171, 16, 13, -0.16), 2.8);
  if (aside) {
    ol(g, '#8daf79', (p) => {
      p.moveTo(147, 162);
      p.quadraticCurveTo(172, 153, 187, 136);
      p.quadraticCurveTo(199, 129, 209, 134);
      p.quadraticCurveTo(222, 141, 210, 149);
      p.quadraticCurveTo(192, 153, 177, 169);
      p.quadraticCurveTo(156, 182, 147, 162);
      p.closePath();
    }, 3.4);
    line(g, 194, 138, 207, 140, 2, '#bfd595');
  } else {
    ol(g, '#8daf79', ell(151, 170, 14, 11, 0.06), 2.8);
  }
  // Little soft moss tufts keep the silhouette friendly.
  ol(g, '#5e875f', (p) => { p.moveTo(52, 58); p.quadraticCurveTo(40, 38, 54, 29); p.quadraticCurveTo(68, 36, 64, 57); p.closePath(); }, 3);
  ol(g, '#5e875f', (p) => { p.moveTo(139, 47); p.quadraticCurveTo(145, 27, 159, 25); p.quadraticCurveTo(169, 39, 157, 56); p.closePath(); }, 3);
  fl(g, '#d8e7a8', ell(140, 67, 7, 3, -0.5));
}

const troll = spec('faery:lateArt:troll', 188, 215, (g) => drawTroll(g, false));
export const trollAside = spec('faery:newStory:troll-aside', 226, 215, (g) => drawTroll(g, true), 94, 207);

const beanstalk = spec('faery:lateArt:beanstalk', 300, 590, (g) => {
  // Thick twisting stalk: broad bends stay legible at game scale.
  ol(g, '#3f9152', (p) => {
    p.moveTo(116, 583); p.bezierCurveTo(93, 527, 196, 474, 169, 411);
    p.bezierCurveTo(141, 351, 78, 330, 111, 278); p.bezierCurveTo(147, 223, 216, 211, 181, 156);
    p.bezierCurveTo(155, 114, 103, 97, 132, 35); p.lineTo(169, 30);
    p.bezierCurveTo(142, 100, 225, 128, 221, 180); p.bezierCurveTo(219, 242, 150, 257, 143, 291);
    p.bezierCurveTo(132, 341, 207, 359, 211, 415); p.bezierCurveTo(218, 485, 124, 531, 153, 583); p.closePath();
  }, 7);
  // Sunlit ribbon marks the winding direction of the stem.
  line(g, 131, 565, 137, 536, 5, '#83c96c');
  line(g, 137, 536, 172, 497, 5, '#83c96c');
  line(g, 172, 497, 180, 461, 5, '#83c96c');
  line(g, 178, 430, 157, 396, 5, '#83c96c');
  line(g, 157, 396, 128, 369, 5, '#83c96c');
  line(g, 122, 326, 143, 293, 5, '#83c96c');
  line(g, 143, 293, 182, 262, 5, '#83c96c');
  line(g, 188, 222, 174, 189, 5, '#83c96c');
  line(g, 174, 189, 144, 163, 5, '#83c96c');
  line(g, 143, 122, 146, 87, 5, '#83c96c');
  // Alternating broad leaf steps, with visible central veins.
  const leaf = (x: number, y: number, side: 1 | -1, size: number): void => {
    g.save(); g.translate(x, y); g.scale(side * size, size);
    ol(g, '#67b95e', (p) => {
      p.moveTo(0, 0); p.quadraticCurveTo(7, -28, 46, -35);
      p.quadraticCurveTo(40, -3, 0, 0); p.closePath();
    }, 4);
    line(g, 3, -2, 39, -29, 2.5, '#a7d879');
    g.restore();
  };
  leaf(146, 520, -1, 1.05); leaf(174, 454, 1, 1.08); leaf(131, 373, -1, 1.12);
  leaf(149, 298, 1, 1.1); leaf(190, 213, -1, 1.08); leaf(159, 145, 1, 1.1);
  leaf(148, 76, -1, 1.02);
  // Curled tendrils at the top echo the soft fairy tale silhouette.
  g.beginPath(); g.moveTo(155, 42); g.bezierCurveTo(105, 13, 82, 31, 96, 51);
  g.bezierCurveTo(108, 67, 125, 50, 112, 43); g.strokeStyle = '#3f9152'; g.lineWidth = 7; g.stroke();
  g.beginPath(); g.moveTo(166, 40); g.bezierCurveTo(209, 7, 237, 21, 222, 43);
  g.bezierCurveTo(210, 60, 192, 48, 204, 39); g.strokeStyle = '#3f9152'; g.lineWidth = 7; g.stroke();
  fl(g, '#a6d77a', circ(96, 51, 4)); fl(g, '#a6d77a', circ(222, 43, 4));
});

const cloudPlatform = spec('faery:lateArt:cloud-platform', 244, 94, (g) => {
  // Flat grounded underside lets it act as a small floating step.
  ol(g, '#8bcce8', (p) => {
    p.moveTo(24, 75); p.quadraticCurveTo(8, 70, 13, 54); p.quadraticCurveTo(16, 40, 32, 39);
    p.quadraticCurveTo(35, 13, 61, 16); p.quadraticCurveTo(79, 0, 98, 18);
    p.quadraticCurveTo(116, 3, 134, 20); p.quadraticCurveTo(156, 8, 170, 27);
    p.quadraticCurveTo(198, 14, 207, 39); p.quadraticCurveTo(230, 42, 230, 59);
    p.quadraticCurveTo(230, 75, 211, 78); p.lineTo(31, 78); p.closePath();
  }, 5);
  fl(g, '#ffffff', ell(83, 36, 38, 22, -0.12));
  fl(g, '#ffffff', ell(137, 33, 31, 19, 0.08));
  line(g, 43, 69, 198, 69, 3, '#d8f2ff');
});

export const faeryTravelArt = { tower, bridge, troll, beanstalk, cloudPlatform } as const;
