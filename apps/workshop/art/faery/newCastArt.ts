import { circ, ell, fl, line, ol, poly, spec } from '../../run/common/draw';

// A crownless prince portrait so the same circlet can crown him or the frog.
const prince = spec('faery:newStory:prince', 155, 275, (g) => {
  // Back hair and head, turned toward the right.
  ol(g, '#654638', ell(83, 54, 31, 37, -0.08), 4);
  ol(g, '#f1c99b', (c) => {
    c.moveTo(69, 27); c.quadraticCurveTo(90, 16, 108, 32);
    c.quadraticCurveTo(121, 42, 116, 60); c.lineTo(108, 76);
    c.quadraticCurveTo(102, 91, 84, 87); c.lineTo(66, 77);
    c.quadraticCurveTo(56, 59, 60, 42); c.closePath();
  }, 4);
  // A friendly nose and one clear profile eye make the facing direction legible.
  ol(g, '#e9b781', poly([[108, 53], [122, 59], [109, 66]]), 2.5);
  fl(g, '#fffdf5', ell(102, 47, 5, 6));
  fl(g, '#243343', circ(104, 48, 2.8));
  line(g, 102, 74, 113, 73, 2, '#a96965');
  // Soft side-swept hair leaves a generous, clean space above the brow for the crown.
  ol(g, '#76513e', (c) => {
    c.moveTo(57, 53); c.quadraticCurveTo(50, 20, 76, 20);
    c.quadraticCurveTo(101, 14, 115, 34); c.quadraticCurveTo(100, 31, 91, 40);
    c.quadraticCurveTo(79, 33, 67, 49); c.lineTo(65, 64); c.closePath();
  }, 3.5);
  fl(g, '#a97855', ell(73, 28, 13, 4, -0.22));
  // Neck and broad green mantle over a cream tunic.
  ol(g, '#e8b989', (c) => {
    c.moveTo(76, 81); c.lineTo(77, 104); c.lineTo(101, 105); c.lineTo(104, 78); c.closePath();
  }, 3);
  ol(g, '#607b43', (c) => {
    c.moveTo(63, 94); c.lineTo(83, 101); c.lineTo(103, 92);
    c.quadraticCurveTo(128, 101, 132, 126); c.lineTo(123, 151);
    c.lineTo(50, 151); c.lineTo(43, 125); c.quadraticCurveTo(46, 104, 63, 94); c.closePath();
  }, 4.5);
  ol(g, '#fff0cf', (c) => {
    c.moveTo(77, 101); c.lineTo(89, 113); c.lineTo(102, 100);
    c.lineTo(119, 128); c.lineTo(112, 190); c.lineTo(59, 190); c.lineTo(54, 128); c.closePath();
  }, 3.5);
  // Moss green fitted jacket panels and collar.
  ol(g, '#78914d', poly([[63, 98], [79, 103], [89, 114], [76, 126], [60, 113]]), 3);
  ol(g, '#78914d', poly([[103, 99], [90, 114], [103, 126], [119, 110]]), 3);
  line(g, 89, 116, 88, 183, 2.5, '#8a6b43');
  for (const y of [135, 151, 167]) fl(g, '#d9ae57', circ(95, y, 2.5));
  // Belt and the small green jewel clasp echo the frog's eye color.
  ol(g, '#80533b', (c) => {
    c.moveTo(56, 181); c.quadraticCurveTo(86, 188, 116, 179);
    c.lineTo(116, 192); c.quadraticCurveTo(86, 201, 57, 194); c.closePath();
  }, 3);
  ol(g, '#d9ae57', poly([[83, 183], [96, 184], [99, 193], [86, 197], [80, 191]]), 2.5);
  fl(g, '#79b95c', circ(89, 190, 3));
  // Right arm reaches out in a welcoming, open-handed pose.
  ol(g, '#607b43', (c) => {
    c.moveTo(118, 105); c.quadraticCurveTo(137, 111, 138, 126);
    c.lineTo(127, 149); c.lineTo(116, 144); c.lineTo(123, 125); c.lineTo(108, 120); c.closePath();
  }, 4);
  ol(g, '#f1c99b', (c) => {
    c.moveTo(128, 145); c.lineTo(139, 132); c.quadraticCurveTo(145, 129, 145, 136);
    c.lineTo(142, 146); c.quadraticCurveTo(151, 139, 153, 145);
    c.quadraticCurveTo(151, 156, 139, 161); c.lineTo(126, 157); c.closePath();
  }, 3);
  // Straight trousers, boots, and a small cape tail give a strong full-body read.
  ol(g, '#64794b', poly([[61, 191], [112, 191], [107, 238], [88, 239], [82, 211], [76, 239], [57, 237]]), 4);
  line(g, 84, 201, 82, 230, 2, '#91a064');
  ol(g, '#704b3c', (c) => {
    c.moveTo(58, 231); c.lineTo(78, 231); c.lineTo(82, 252);
    c.quadraticCurveTo(72, 261, 48, 255); c.lineTo(49, 247); c.closePath();
  }, 3.5);
  ol(g, '#704b3c', (c) => {
    c.moveTo(88, 231); c.lineTo(107, 230); c.lineTo(115, 248);
    c.quadraticCurveTo(115, 258, 91, 255); c.lineTo(84, 250); c.closePath();
  }, 3.5);
  line(g, 53, 249, 76, 250, 2, '#d6ad65');
  line(g, 94, 248, 109, 248, 2, '#d6ad65');
  ol(g, '#4f6c3c', poly([[53, 103], [42, 121], [51, 152], [61, 145], [57, 124], [69, 111]]), 3);
  fl(g, '#829855', ell(49, 128, 4, 12, -0.2));
}, 78, 268);

// Simple open circlet, with one leaf-green jewel; reusable on the prince or frog.
const crown = spec('faery:newStory:crown', 66, 48, (g) => {
  ol(g, '#d9a944', (c) => {
    c.moveTo(5, 36); c.lineTo(9, 12); c.lineTo(23, 25); c.lineTo(32, 5);
    c.lineTo(43, 25); c.lineTo(57, 12); c.lineTo(61, 36); c.closePath();
  }, 3.5);
  ol(g, '#f2cc69', (c) => {
    c.moveTo(10, 33); c.lineTo(13, 19); c.lineTo(24, 29); c.lineTo(32, 12);
    c.lineTo(42, 29); c.lineTo(54, 19); c.lineTo(57, 33); c.closePath();
  }, 2);
  ol(g, '#d9a944', (c) => {
    c.moveTo(8, 35); c.quadraticCurveTo(32, 40, 58, 35); c.lineTo(59, 42);
    c.quadraticCurveTo(33, 48, 7, 42); c.closePath();
  }, 2.5);
  ol(g, '#5d9c50', poly([[32, 20], [39, 27], [32, 34], [25, 27]]), 2);
  fl(g, '#a8d879', ell(30, 25, 2, 3, -0.3));
  for (const x of [14, 50]) fl(g, '#fff0b1', circ(x, 37, 1.5));
}, 33, 44);

// Small side-view pony: soft cream coat, chestnut mane, and sturdy feathered legs.
const pony = spec('faery:newStory:pony', 232, 180, (g) => {
  // Tail first so it sits behind the rounded body.
  ol(g, '#9b5c3d', (c) => {
    c.moveTo(48, 85); c.quadraticCurveTo(26, 78, 21, 95);
    c.quadraticCurveTo(14, 108, 25, 114); c.quadraticCurveTo(32, 100, 47, 101); c.closePath();
  }, 3.5);
  fl(g, '#c47c4c', ell(25, 103, 7, 13, -0.45));
  // Four short draft legs, with rear pair slightly offset for depth.
  ol(g, '#ead5b1', (c) => {
    c.moveTo(62, 111); c.lineTo(83, 113); c.lineTo(79, 156); c.lineTo(63, 157); c.closePath();
  }, 3.5);
  ol(g, '#f3e4c7', (c) => {
    c.moveTo(89, 113); c.lineTo(109, 113); c.lineTo(107, 158); c.lineTo(91, 158); c.closePath();
  }, 3.5);
  ol(g, '#ead5b1', (c) => {
    c.moveTo(137, 111); c.lineTo(157, 111); c.lineTo(155, 156); c.lineTo(138, 157); c.closePath();
  }, 3.5);
  ol(g, '#f3e4c7', (c) => {
    c.moveTo(164, 107); c.lineTo(184, 104); c.lineTo(187, 154); c.lineTo(169, 157); c.closePath();
  }, 3.5);
  for (const [x, y] of [[71, 157], [99, 158], [146, 157], [178, 155]]) {
    ol(g, '#715041', (c) => {
      c.moveTo(x - 8, y - 3); c.lineTo(x + 8, y - 3); c.lineTo(x + 7, y + 4);
      c.quadraticCurveTo(x, y + 8, x - 8, y + 4); c.closePath();
    }, 2.5);
  }
  // Compact rounded barrel and a cream shoulder highlight.
  ol(g, '#b8774b', ell(119, 91, 66, 39, -0.04), 4.5);
  ol(g, '#f1dfbd', ell(123, 83, 53, 29, -0.04), 3.5);
  fl(g, '#fff1d4', ell(116, 70, 27, 8, -0.12));
  // Strong neck rises to a small head facing right.
  ol(g, '#f1dfbd', (c) => {
    c.moveTo(151, 83); c.quadraticCurveTo(160, 53, 174, 35);
    c.lineTo(194, 37); c.quadraticCurveTo(194, 61, 179, 91);
    c.lineTo(169, 109); c.lineTo(151, 105); c.closePath();
  }, 4);
  ol(g, '#b8774b', (c) => {
    c.moveTo(174, 43); c.quadraticCurveTo(183, 22, 204, 29);
    c.lineTo(218, 43); c.lineTo(211, 56); c.lineTo(188, 60); c.closePath();
  }, 4);
  // Muzzle, nostril, bright eye, and upright ears make the tiny face read at scale.
  ol(g, '#f3e4c7', ell(210, 49, 16, 10, 0.12), 3);
  fl(g, '#563c36', circ(220, 49, 2.2));
  fl(g, '#fffdf5', circ(197, 37, 4.2));
  fl(g, '#243343', circ(199, 38, 2));
  ol(g, '#b8774b', poly([[183, 32], [178, 12], [191, 27]]), 2.8);
  ol(g, '#b8774b', poly([[198, 30], [202, 12], [208, 34]]), 2.8);
  fl(g, '#eaa0a0', poly([[182, 26], [181, 18], [187, 27]]));
  // Chestnut forelock and swept mane, with a few broad locks.
  ol(g, '#8b5038', (c) => {
    c.moveTo(171, 38); c.quadraticCurveTo(165, 20, 176, 16);
    c.quadraticCurveTo(181, 9, 188, 19); c.quadraticCurveTo(196, 11, 202, 23);
    c.lineTo(196, 42); c.quadraticCurveTo(186, 32, 180, 43); c.closePath();
  }, 3);
  ol(g, '#8b5038', (c) => {
    c.moveTo(163, 57); c.quadraticCurveTo(150, 43, 159, 34);
    c.quadraticCurveTo(160, 48, 168, 46); c.quadraticCurveTo(164, 34, 173, 29);
    c.lineTo(177, 48); c.closePath();
  }, 2.8);
  line(g, 161, 59, 172, 77, 3, '#8b5038');
  // Harness collar and gold ring are positioned for the separate hitch art.
  ol(g, '#80533b', (c) => {
    c.moveTo(157, 70); c.quadraticCurveTo(166, 75, 175, 72); c.lineTo(170, 83);
    c.quadraticCurveTo(162, 85, 153, 80); c.closePath();
  }, 2.8);
  ol(g, '#e0b34f', ell(157, 78, 5, 5), 2);
  line(g, 111, 117, 111, 150, 2, '#d7c19d');
  line(g, 148, 117, 148, 149, 2, '#d7c19d');
}, 116, 172);

// Separate double leather traces and gold snaps; mount horizontally between coach and collar.
const hitch = spec('faery:newStory:hitch', 184, 55, (g) => {
  // The dark leather underside keeps both slim straps visible over most ground colors.
  line(g, 9, 17, 171, 21, 9, '#694535');
  line(g, 10, 35, 171, 31, 9, '#694535');
  line(g, 10, 16, 170, 20, 4, '#b77a4b');
  line(g, 10, 34, 170, 30, 4, '#b77a4b');
  // A short crosspiece and paired buckles attach to a pony's chest harness.
  ol(g, '#80533b', (c) => {
    c.moveTo(155, 12); c.lineTo(172, 11); c.lineTo(177, 38); c.lineTo(160, 40); c.closePath();
  }, 3);
  ol(g, '#e3b84f', (c) => {
    c.moveTo(160, 17); c.lineTo(169, 17); c.lineTo(170, 23); c.lineTo(161, 23); c.closePath();
  }, 2);
  ol(g, '#e3b84f', (c) => {
    c.moveTo(161, 28); c.lineTo(170, 28); c.lineTo(171, 34); c.lineTo(162, 34); c.closePath();
  }, 2);
  fl(g, '#fff0ae', circ(164, 19, 1.2));
  fl(g, '#fff0ae', circ(165, 30, 1.2));
  // Coach-side loop and rivets finish the free end without a baked coach/backdrop.
  ol(g, '#d5a64c', ell(12, 26, 8, 14), 3);
  ol(g, '#b77a4b', ell(12, 26, 3, 8), 2);
  for (const x of [31, 143]) fl(g, '#e6c06b', circ(x, x === 31 ? 17 : 20, 2));
}, 92, 28);

export const faeryNewCast = { prince, crown, pony, hitch } as const;
