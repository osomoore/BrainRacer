import type Phaser from 'phaser';
import { partImage, type PartSpec } from '../bake';
import { FAERY_VARIANTS } from '../../content/faery/variants';
import { circ, ell, fl, line, ol, poly, spec, type Ctx2D } from '../../run/common/draw';

const frog = spec('faery:buddyArt:frog', 100, 95, (g) => {
  ol(g, '#65995f', ell(26, 75, 20, 10, -0.18), 3.5);
  ol(g, '#689151', ell(68, 75, 21, 11, 0.13), 3.5);
  ol(g, '#81b667', ell(50, 62, 34, 23), 3.5);
  fl(g, '#d8db96', ell(55, 70, 22, 10, 0.1));
  ol(g, '#8abe6d', (c) => {
    c.moveTo(21, 43);
    c.bezierCurveTo(13, 24, 27, 11, 42, 23);
    c.quadraticCurveTo(53, 18, 63, 22);
    c.bezierCurveTo(75, 7, 92, 22, 86, 40);
    c.bezierCurveTo(99, 58, 77, 67, 54, 66);
    c.bezierCurveTo(31, 66, 12, 58, 21, 43);
    c.closePath();
  }, 3.5);
  // The dark pupils and the little smile stay in place in painted variants.
  for (const [x, y] of [[32, 34], [75, 34]]) {
    fl(g, '#fff6dd', ell(x, y, 8, 8));
    fl(g, '#1b1b3a', ell(x + 2, y, 4.4, 5));
    fl(g, '#fff6dd', circ(x + 3, y - 2, 1.5));
  }
  fl(g, '#e7aa91', ell(77, 51, 7, 3.5));
  g.beginPath();
  g.moveTo(56, 49);
  g.quadraticCurveTo(63, 56, 70, 49);
  g.lineWidth = 2.6;
  g.strokeStyle = '#1b1b3a';
  g.stroke();
  ol(g, '#8abe6d', ell(55, 81, 13, 6, -0.08), 3);
}, 50, 87);

const squirrel = spec('faery:buddyArt:squirrel', 160, 128, (g) => {
  ol(g, '#ba6d4b', (c) => {
    c.moveTo(90, 105);
    c.bezierCurveTo(38, 123, 9, 105, 15, 79);
    c.bezierCurveTo(-1, 58, 12, 21, 38, 26);
    c.bezierCurveTo(47, 2, 82, 6, 85, 32);
    c.bezierCurveTo(110, 38, 91, 72, 67, 75);
    c.bezierCurveTo(62, 91, 74, 97, 90, 91);
    c.closePath();
  }, 4);
  fl(g, '#dfa076', (c) => {
    c.moveTo(28, 81);
    c.bezierCurveTo(16, 53, 42, 34, 64, 30);
    c.bezierCurveTo(77, 44, 51, 62, 49, 79);
    c.bezierCurveTo(48, 89, 52, 97, 59, 103);
    c.quadraticCurveTo(40, 99, 28, 81);
    c.closePath();
  });
  ol(g, '#b96b49', ell(108, 111, 25, 9, 0.03), 3.5);
  ol(g, '#ce8558', ell(104, 90, 25, 28, -0.22), 4);
  fl(g, '#f2c49b', ell(115, 94, 14, 20, -0.28));
  ol(g, '#ce8558', (c) => {
    c.moveTo(94, 63);
    c.quadraticCurveTo(90, 35, 104, 32);
    c.quadraticCurveTo(112, 36, 116, 49);
    c.bezierCurveTo(135, 44, 149, 56, 149, 68);
    c.bezierCurveTo(151, 80, 133, 87, 119, 84);
    c.quadraticCurveTo(96, 81, 94, 63);
    c.closePath();
  }, 4);
  fl(g, '#efa98d', ell(103, 44, 3.5, 7, -0.35));
  fl(g, '#f4cb9c', ell(136, 74, 11, 7, -0.1));
  fl(g, '#1b1b3a', ell(128, 62, 5, 6));
  fl(g, '#fff4dd', circ(129, 60, 1.9));
  fl(g, '#1b1b3a', ell(148, 67, 3.7, 3));
  ol(g, '#dfa279', ell(126, 97, 11, 6, -0.45), 3);
}, 103, 120);

const wren = spec('faery:buddyArt:wren', 145, 115, (g) => {
  ol(g, '#997562', (c) => {
    c.moveTo(67, 75);
    c.quadraticCurveTo(14, 63, 10, 36);
    c.quadraticCurveTo(37, 34, 72, 52);
    c.closePath();
  }, 4);
  ol(g, '#ad826c', (c) => {
    c.moveTo(47, 62);
    c.bezierCurveTo(48, 22, 82, 10, 99, 27);
    c.bezierCurveTo(115, 15, 135, 30, 134, 49);
    c.bezierCurveTo(132, 82, 108, 106, 72, 100);
    c.quadraticCurveTo(47, 96, 47, 62);
    c.closePath();
  }, 4);
  fl(g, '#ead2a9', ell(107, 68, 19, 24, 0.39));
  ol(g, '#d4a686', (c) => {
    c.moveTo(98, 71);
    c.bezierCurveTo(77, 29, 60, 19, 38, 9);
    c.quadraticCurveTo(30, 34, 52, 56);
    c.quadraticCurveTo(47, 73, 74, 83);
    c.quadraticCurveTo(89, 89, 98, 71);
    c.closePath();
  }, 3.5);
  line(g, 49, 33, 76, 65, 3, '#a57968');
  line(g, 54, 51, 73, 69, 2.5, '#a57968');
  ol(g, '#eab366', poly([[129, 44], [141, 50], [128, 54]]), 2.5);
  fl(g, '#1b1b3a', ell(121, 43, 4.6, 5));
  fl(g, '#fff5e5', circ(122, 42, 1.6));
  fl(g, '#ffebc5', ell(117, 33, 8, 2.5, -0.07));
}, 92, 104);

const butterfly = spec('faery:buddyArt:butterfly', 76, 70, (g) => {
  for (const flip of [-1, 1]) {
    g.save();
    g.translate(38, 32);
    g.scale(flip, 1);
    ol(g, '#df953c', (c) => {
      c.moveTo(0, 2);
      c.bezierCurveTo(26, -5, 40, 15, 27, 24);
      c.bezierCurveTo(17, 31, 4, 23, 0, 7);
      c.closePath();
    }, 3);
    ol(g, '#ffd567', (c) => {
      c.moveTo(0, 5);
      c.bezierCurveTo(4, -20, 12, -28, 25, -24);
      c.bezierCurveTo(38, -20, 33, 4, 17, 10);
      c.quadraticCurveTo(8, 13, 0, 5);
      c.closePath();
    }, 3);
    fl(g, '#fff0a7', ell(19, -12, 6, 9, 0.66));
    fl(g, '#fac760', circ(19, 17, 4));
    line(g, 2, -8, 8, -20, 2.7, '#1b1b3a');
    g.restore();
  }
  ol(g, '#de924d', ell(38, 34, 3.5, 15), 2.5);
}, 38, 62);

const pendant = spec('faery:buddyArt:pendant', 118, 80, (g) => {
  const necklace = (c: Ctx2D) => {
    c.moveTo(13, 11);
    c.bezierCurveTo(21, 29, 37, 35, 59, 45);
    c.bezierCurveTo(81, 35, 97, 29, 105, 11);
  };
  for (const [width, color] of [[5, '#1b1b3a'], [2.6, '#f4ca73']] as const) {
    g.beginPath();
    necklace(g);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  ol(g, '#f3c568', ell(59, 56, 16, 18), 3.5);
  ol(g, '#7b71b8', poly([[59, 42], [70, 55], [59, 69], [48, 55]]), 2.2);
  fl(g, '#d9c6f8', poly([[59, 44], [60, 56], [50, 55]]));
  fl(g, '#b296dc', poly([[70, 55], [60, 56], [59, 68]]));
}, 59, 9);

const shadeTree = spec('faery:buddyArt:shadeTree', 390, 490, (g) => {
  ol(g, '#976448', (c) => {
    c.moveTo(224, 475);
    c.bezierCurveTo(247, 444, 263, 360, 249, 271);
    c.bezierCurveTo(240, 222, 201, 191, 160, 173);
    c.lineTo(176, 143);
    c.quadraticCurveTo(224, 154, 251, 189);
    c.quadraticCurveTo(262, 160, 287, 132);
    c.lineTo(320, 143);
    c.bezierCurveTo(284, 199, 282, 224, 292, 270);
    c.bezierCurveTo(302, 345, 291, 435, 332, 474);
    c.quadraticCurveTo(285, 491, 224, 475);
    c.closePath();
  }, 6);
  line(g, 270, 448, 277, 373, 7, '#c08e5f');
  line(g, 266, 340, 260, 288, 6, '#795140');
  ol(g, '#558550', (c) => {
    c.moveTo(27, 164);
    c.bezierCurveTo(2, 132, 18, 92, 60, 78);
    c.bezierCurveTo(61, 35, 120, 16, 157, 40);
    c.bezierCurveTo(186, 5, 262, 4, 283, 47);
    c.bezierCurveTo(340, 39, 368, 77, 362, 119);
    c.bezierCurveTo(398, 147, 374, 192, 327, 192);
    c.bezierCurveTo(306, 223, 252, 229, 210, 199);
    c.bezierCurveTo(163, 232, 104, 219, 83, 191);
    c.quadraticCurveTo(43, 205, 27, 164);
    c.closePath();
  }, 7);
  for (const [x, y, rx, ry] of [[79, 119, 43, 29], [130, 80, 48, 31], [215, 65, 58, 31], [291, 98, 49, 32], [187, 124, 69, 38]]) {
    fl(g, '#85ad56', ell(x, y, rx, ry, -0.1));
  }
  for (const [x, y, rx, ry] of [[107, 71, 25, 12], [198, 53, 43, 14], [277, 84, 30, 13], [157, 116, 24, 13]]) {
    fl(g, '#a2c66b', ell(x, y, rx, ry, -0.18));
  }
}, 273, 479);

const meadowFlowers = spec('faery:buddyArt:meadowFlowers', 185, 112, (g) => {
  const flower = (x: number, y: number, base: number, size: number, color: string) => {
    line(g, base, 102, x, y + 7, 4, '#4b8055');
    fl(g, '#74a55f', ell((base + x) / 2 + 7, (102 + y) / 2, 12, 4, -0.55));
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4 - Math.PI / 2;
      ol(g, color, ell(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.91, size * 0.76, a), 2.4);
    }
    ol(g, '#eab74e', circ(x, y, size * 0.62), 2.2);
  };
  flower(35, 61, 49, 11, '#e4d1e8');
  flower(88, 30, 91, 13, '#fff1cc');
  flower(144, 53, 125, 12, '#f1b6be');
}, 89, 104);

const warmRock = spec('faery:buddyArt:warmRock', 125, 75, (g) => {
  ol(g, '#9b9093', (c) => {
    c.moveTo(8, 58);
    c.quadraticCurveTo(11, 30, 43, 17);
    c.quadraticCurveTo(72, 6, 92, 20);
    c.quadraticCurveTo(116, 29, 119, 56);
    c.quadraticCurveTo(106, 68, 64, 67);
    c.quadraticCurveTo(25, 70, 8, 58);
    c.closePath();
  }, 4);
  fl(g, '#ccb7ae', (c) => {
    c.moveTo(18, 49);
    c.quadraticCurveTo(30, 25, 56, 23);
    c.quadraticCurveTo(82, 17, 100, 37);
    c.quadraticCurveTo(70, 33, 53, 44);
    c.quadraticCurveTo(38, 51, 18, 49);
    c.closePath();
  });
  fl(g, '#739360', ell(23, 56, 10, 3, -0.12));
  fl(g, '#829c63', ell(31, 59, 9, 3, 0.02));
}, 62, 69);

/** Eye in the house treatment: cream sclera, dark pupil, single glint. */
function eye(g: Ctx2D, x: number, y: number, r = 5): void {
  fl(g, '#fff6dd', ell(x, y, r + 2.4, r + 2.6));
  fl(g, '#1b1b3a', ell(x + 0.8, y, r * 0.9, r));
  fl(g, '#fff6dd', circ(x + 1.4, y - 1.6, r * 0.34));
}

const firefly = spec('faery:buddyArt:firefly', 112, 92, (g) => {
  // Wings first so the body laps over their roots. Rooted at the thorax and fanning back over the abdomen.
  for (const [cx, cy, rot] of [[42, 27, 0.40], [38, 34, 0.22]] as const) {
    ol(g, '#e7f3cf', ell(cx, cy, 25, 9, rot), 2.6);
  }
  ol(g, '#f2c14e', (c) => {
    c.moveTo(24, 52);
    c.bezierCurveTo(16, 38, 30, 28, 48, 31);
    c.quadraticCurveTo(68, 33, 72, 47);
    c.quadraticCurveTo(66, 62, 46, 63);
    c.bezierCurveTo(31, 64, 25, 60, 24, 52);
    c.closePath();
  }, 3.5);
  // The lantern end glows; painted variants keep the warm gradient here.
  fl(g, '#fff3a8', ell(28, 50, 15, 13));
  ol(g, '#ffe066', ell(24, 50, 11, 10), 2.8);
  ol(g, '#8c9a52', ell(78, 44, 15, 14), 3.5);
  eye(g, 84, 41, 4.6);
  line(g, 88, 32, 99, 20, 2.6, '#1b1b3a');
  line(g, 83, 31, 88, 17, 2.6, '#1b1b3a');
  fl(g, '#1b1b3a', circ(99, 19, 2.3));
  fl(g, '#1b1b3a', circ(88, 16, 2.3));
}, 56, 84);

const bumblebee = spec('faery:buddyArt:bumblebee', 122, 100, (g) => {
  // Rooted at the thorax and fanning back over the abdomen.
  for (const [cx, cy, rot] of [[46, 25, 0.42], [42, 33, 0.24]] as const) {
    ol(g, '#eaf4fb', ell(cx, cy, 27, 10, rot), 2.6);
  }
  const body = (c: Ctx2D) => {
    c.moveTo(22, 58);
    c.bezierCurveTo(16, 40, 34, 29, 56, 32);
    c.quadraticCurveTo(80, 35, 84, 52);
    c.quadraticCurveTo(76, 70, 50, 71);
    c.bezierCurveTo(31, 72, 23, 68, 22, 58);
    c.closePath();
  };
  ol(g, '#f6c636', body, 3.8);
  // Two bands, clipped to the body so they read as stripes rather than bars.
  g.save();
  g.beginPath();
  body(g);
  g.clip();
  for (const x of [38, 60]) fl(g, '#4a3b22', ell(x, 51, 7, 26, 0.06));
  g.restore();
  // Re-stroke only: filling again here would bury the stripes.
  g.beginPath();
  body(g);
  g.lineWidth = 3.8;
  g.strokeStyle = '#1b1b3a';
  g.stroke();
  ol(g, '#3d3119', ell(92, 48, 16, 15), 3.5);
  eye(g, 98, 45, 4.8);
  line(g, 96, 35, 105, 22, 2.6, '#1b1b3a');
  fl(g, '#1b1b3a', circ(105, 21, 2.4));
}, 61, 92);

const seahorse = spec('faery:buddyArt:seahorse', 96, 136, (g) => {
  ol(g, '#8fc9d8', (c) => {
    // Head and snout at the top right, down the belly, into a curled tail.
    c.moveTo(70, 26);
    c.quadraticCurveTo(86, 30, 84, 42);
    c.quadraticCurveTo(76, 52, 62, 50);
    c.bezierCurveTo(58, 72, 52, 86, 44, 98);
    c.bezierCurveTo(60, 104, 62, 122, 44, 125);
    c.bezierCurveTo(24, 127, 20, 106, 32, 98);
    c.bezierCurveTo(40, 82, 44, 66, 44, 48);
    c.bezierCurveTo(42, 28, 54, 18, 70, 26);
    c.closePath();
  }, 3.8);
  fl(g, '#cdeaf0', (c) => {
    c.moveTo(60, 52);
    c.bezierCurveTo(56, 72, 50, 86, 42, 97);
    c.quadraticCurveTo(52, 86, 56, 68);
    c.quadraticCurveTo(60, 58, 60, 52);
    c.closePath();
  });
  // Crest and dorsal ridge.
  ol(g, '#f0b9c8', (c) => {
    c.moveTo(56, 20);
    c.quadraticCurveTo(52, 6, 44, 10);
    c.quadraticCurveTo(44, 20, 48, 26);
    c.closePath();
  }, 2.8);
  for (const [x, y, r] of [[38, 54, 6], [34, 70, 5.5], [32, 85, 5]] as const) {
    ol(g, '#f0b9c8', ell(x, y, r, r * 0.62, -0.5), 2.4);
  }
  ol(g, '#a9d9e4', poly([[82, 36], [94, 40], [82, 44]]), 2.4);
  eye(g, 66, 34, 4.6);
}, 48, 128);

export const faeryBuddyArt = {
  frog, squirrel, wren, butterfly, pendant, shadeTree, meadowFlowers, warmRock,
  firefly, bumblebee, seahorse,
} as const;

/**
 * Swatch for a Friend: the creature itself. A Friend is not worn, so a render of the model would give every
 * variant the same picture. Drawn from the baked texture so a painted creature shows its paint, not its shape.
 * "Just Me" returns null and falls back to the model render, which is the honest picture of having no friend.
 */
export function friendSwatchTexture(scene: Phaser.Scene, variant: string, size: number): string | null {
  const spec = faeryFriendArt(variant);
  if (!spec) return null;
  const key = `ws:sw:faery:friend:${variant}:${size}`;
  if (scene.textures.exists(key)) return key;
  const img = partImage(scene, spec);
  const k = (size / Math.max(spec.w, spec.h)) * 0.88;
  img.setScale(img.scaleX * k, img.scaleY * k);
  const rt = scene.make.renderTexture({ x: 0, y: 0, width: size, height: size }, false);
  // rt.draw puts the spec origin at the given point, so offset it to centre the creature's box.
  rt.draw(img, size / 2 + (spec.ox - spec.w / 2) * k, size / 2 + (spec.oy - spec.h / 2) * k);
  rt.saveTexture(key);
  img.destroy();
  rt.destroy();
  return key;
}

/**
 * Whether a Friend variant should pace at ground level in the selection menu rather than fly the aerial orbit,
 * read from its frozen `friend:ground` tag in content/faery/variants.ts (docs/FAERY.md). Squirrel is the only
 * one today; a future ground friend picks this up automatically from its tag, no code change needed here.
 *
 * Water friends (Frog, Seahorse - `friend:water`) deliberately stay on the aerial orbit: the user's ask only
 * named ground friends, and hovering reads fine as an abstraction of swimming/floating beside her, so changing
 * their established menu motion risked a visual regression nobody asked for.
 */
export function friendIsGrounded(variantId: string): boolean {
  return FAERY_VARIANTS.find((v) => v.id === variantId)?.tags.includes('friend:ground') ?? false;
}

/**
 * Whether a Friend variant should hop (bounce periodically at ground level) rather than orbit/hover. Distinct from
 * `friendIsGrounded` so other uses of the tag are preserved. Hopping creatures (Squirrel, Frog) bounce during
 * their preview; non-hopping creatures hover (Firefly, Bumblebee fly; Seahorse swims in place, both via orbit).
 */
export function friendHops(variantId: string): boolean {
  return variantId === 'friend.squirrel' || variantId === 'friend.frog';
}

/** The creature that roams beside the faery for an equipped `friend.*` variant; null for "Just Me". */
export function faeryFriendArt(variantId: string): PartSpec | null {
  switch (variantId) {
    case 'friend.frog': return frog;
    case 'friend.squirrel': return squirrel;
    case 'friend.firefly': return firefly;
    case 'friend.bumblebee': return bumblebee;
    case 'friend.seahorse': return seahorse;
    default: return null;
  }
}
