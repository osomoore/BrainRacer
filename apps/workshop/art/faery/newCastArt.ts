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
  ol(g, '#f2cc69', (c) => {
    c.moveTo(12, 40); c.lineTo(6, 18); c.quadraticCurveTo(5, 12, 11, 15);
    c.quadraticCurveTo(19, 24, 24, 20); c.lineTo(30, 8);
    c.quadraticCurveTo(33, 3, 36, 8); c.lineTo(42, 20);
    c.quadraticCurveTo(47, 24, 55, 15); c.quadraticCurveTo(61, 12, 60, 18);
    c.lineTo(54, 40); c.quadraticCurveTo(33, 47, 12, 40); c.closePath();
  }, 3);
  fl(g, '#cc9336', (c) => {
    c.moveTo(12, 34); c.quadraticCurveTo(33, 40, 55, 34);
    c.lineTo(54, 40); c.quadraticCurveTo(33, 46, 12, 40); c.closePath();
  });
  ol(g, '#49905b', ell(33, 26, 7, 9), 2);
  fl(g, '#a8e1a0', ell(31, 23, 2, 3, -0.3));
}, 33, 44);

// Small side-view pony: soft cream coat, chestnut mane, and sturdy feathered legs.
const pony = spec('faery:newStory:pony', 232, 180, (g) => {
  // Tail first so it sits behind the rounded body.
  ol(g, '#9b5c3d', (c) => {
    c.moveTo(48, 85); c.quadraticCurveTo(26, 78, 21, 95);
    c.quadraticCurveTo(14, 108, 25, 114); c.quadraticCurveTo(32, 100, 47, 101); c.closePath();
  }, 3.5);
  fl(g, '#c47c4c', ell(25, 103, 7, 13, -0.45));
  // Far legs sit in shadow. Each pair attaches at the rump and shoulder.
  ol(g, '#c49a78', poly([[68,100],[90,107],[87,128],[76,141],[75,156],[61,156],[62,137],[71,123]]), 3);
  ol(g, '#c49a78', poly([[149,102],[168,100],[163,127],[163,156],[149,156],[148,131]]), 3);
  for (const x of [61, 149]) ol(g, '#715041', poly([[x,151],[x+13,151],[x+17,159],[x,159]]), 2);
  // The near legs, barrel and neck share one outline.
  ol(g, '#f1dfbd', (c) => {
    c.moveTo(50, 82); c.quadraticCurveTo(65, 62, 92, 69);
    c.quadraticCurveTo(129, 78, 151, 68); c.quadraticCurveTo(161, 43, 176, 33);
    c.quadraticCurveTo(191, 23, 204, 34); c.lineTo(224, 55);
    c.quadraticCurveTo(231, 63, 222, 71); c.quadraticCurveTo(214, 77, 205, 71);
    c.lineTo(189, 59); c.quadraticCurveTo(190, 87, 180, 111);
    c.lineTo(181, 160); c.lineTo(166, 160); c.lineTo(163, 120);
    c.quadraticCurveTo(136, 132, 102, 118); c.quadraticCurveTo(100, 132, 90, 142);
    c.lineTo(94, 160); c.lineTo(78, 160); c.lineTo(74, 140); c.lineTo(79, 126);
    c.quadraticCurveTo(41, 112, 50, 82); c.closePath();
  }, 4);
  for (const x of [78, 166]) ol(g, '#715041', poly([[x,154],[x+14,154],[x+18,163],[x,163]]), 2.5);
  fl(g, '#fff1d4', ell(109, 89, 37, 11, 0.08));
  fl(g, '#d4aa8a', ell(218, 64, 9, 7, 0.23));
  fl(g, '#563c36', circ(221, 62, 2.1));
  fl(g, '#243343', ell(197, 44, 3.5, 4.5));
  fl(g, '#fffdf5', circ(198, 43, 1.2));
  // Upright ears and chestnut mane follow the back of the neck.
  ol(g, '#f1dfbd', poly([[180,33],[177,13],[191,28]]), 3);
  ol(g, '#c78f6b', poly([[191,31],[199,15],[201,34]]), 2.5);
  ol(g, '#8b5038', (c) => {
    c.moveTo(150, 68); c.quadraticCurveTo(147, 50, 173, 30);
    c.quadraticCurveTo(190, 22, 201, 34); c.quadraticCurveTo(194, 35, 187, 40);
    c.lineTo(177, 38); c.quadraticCurveTo(165, 49, 161, 68);
    c.quadraticCurveTo(156, 77, 148, 79); c.closePath();
  }, 3);
  // Harness collar and gold ring are positioned for the separate hitch art.
  ol(g, '#80533b', (c) => {
    c.moveTo(173, 53); c.quadraticCurveTo(176, 72, 190, 77); c.lineTo(188, 88);
    c.quadraticCurveTo(171, 84, 166, 61); c.closePath();
  }, 2.8);
  ol(g, '#e0b34f', ell(157, 78, 5, 5), 2);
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
