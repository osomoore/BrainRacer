import { OUTLINE, type PartSpec } from '../../../art/bake';
import { bakeKey, circ, ell, fl, line, ol, poly, rr, spec, vGradient } from '../../common/draw';
import type { SideStage } from '../../common/side';

const INK = OUTLINE;

/** Warm palace interior and parquet floor, repeated behind the play lane. */
export function palaceHall(stage: SideStage): void {
  const tileW = 960, ground = 1300, floorDepth = 490;
  const key = bakeKey(stage.scene, 'faery:palace-hall', tileW, ground + floorDepth, (g) => {
    // Tall lilac walls, gilded pilasters and a moonlit arched window.
    g.fillStyle = vGradient(g, ground, '#785b91', '#493d69', [0.54, '#9b78a5']);
    g.fillRect(0, 0, tileW, ground);
    // Keep the room tall enough to cover the split-screen view.
    g.translate(0, ground - 690);
    for (const x of [26, 438, 850]) {
      ol(g, vGradient(g, 540, '#ffe7a0', '#bd844e'), (c) => { c.moveTo(x - 19, 0); c.lineTo(x + 19, 0); c.lineTo(x + 25, 544); c.lineTo(x, 560); c.lineTo(x - 25, 544); c.closePath(); }, 4);
      line(g, x, 38, x, 523, 3, '#fff0bd');
      ol(g, '#f6cf80', poly([[x - 31, 55], [x, 30], [x + 31, 55], [x + 23, 70], [x - 23, 70]]), 3);
    }
    const arch = (c: CanvasRenderingContext2D) => {
      c.moveTo(127, 548); c.lineTo(127, 212); c.quadraticCurveTo(127, 26, 266, 26);
      c.quadraticCurveTo(405, 26, 405, 212); c.lineTo(405, 548); c.closePath();
    };
    ol(g, '#e9bc76', arch, 10);
    const inner = (c: CanvasRenderingContext2D) => {
      c.moveTo(151, 539); c.lineTo(151, 215); c.quadraticCurveTo(151, 52, 266, 52);
      c.quadraticCurveTo(381, 52, 381, 215); c.lineTo(381, 539); c.closePath();
    };
    ol(g, vGradient(g, 500, '#243866', '#7163a0', [0.65, '#3a477a']), inner, 5);
    // Crescent moon and small stars in the blue night glass.
    fl(g, '#ffe7a0', circ(323, 132, 34));
    fl(g, '#4b4c80', circ(338, 118, 30));
    for (const [x, y, r] of [[205, 150, 5], [263, 205, 4], [349, 224, 5], [225, 271, 3], [300, 77, 3]] as const) {
      fl(g, '#fff3cb', poly([[x, y-r*1.8], [x+r*.45,y-r*.45], [x+r*1.8,y], [x+r*.45,y+r*.45], [x,y+r*1.8], [x-r*.45,y+r*.45], [x-r*1.8,y], [x-r*.45,y-r*.45]]));
    }
    for (const x of [177, 266, 355]) line(g, x, 56, x, 541, 4, '#d8b884');
    line(g, 145, 291, 388, 291, 4, '#d8b884');
    // Velvet banners with gold fringe and a simple heart crest.
    for (const x of [505, 690]) {
      ol(g, vGradient(g, 260, '#e95f89', '#a93669'), (c) => { c.moveTo(x, 54); c.lineTo(x+116, 54); c.lineTo(x+111, 267); c.lineTo(x+58, 238); c.lineTo(x+5, 267); c.closePath(); }, 5);
      line(g, x+58, 57, x+58, 81, 5, '#f5d58c');
      fl(g, '#f3cc7f', (c) => { c.moveTo(x+58, 113); c.bezierCurveTo(x+23, 92, x+24, 143, x+58, 157); c.bezierCurveTo(x+92, 143, x+93, 92, x+58, 113); c.closePath(); });
      for (let i = 0; i < 5; i++) fl(g, '#ffe3a1', circ(x+13+i*22, 263, 3));
    }
    // Grand crystal chandelier hangs high, leaving the middle open for the characters.
    line(g, 266, 0, 266, 62, 5, '#efcd86');
    ol(g, '#f6d88e', (c) => { c.moveTo(205, 65); c.quadraticCurveTo(266, 42, 327, 65); c.lineTo(309, 82); c.lineTo(223, 82); c.closePath(); }, 4);
    for (const x of [226, 246, 266, 286, 306]) {
      line(g, x, 79, x, 131, 3, '#f4d58b');
      ol(g, '#fff0b1', (c) => { c.moveTo(x-10, 124); c.quadraticCurveTo(x, 112, x+10, 124); c.lineTo(x+5, 139); c.lineTo(x-5, 139); c.closePath(); }, 3);
      fl(g, '#fff3bd', circ(x, 133, 5));
    }
    // Wall moulding and a repeating parquet dance floor.
    ol(g, '#e2b86e', rr(0, 520, tileW, 25, 4), 4);
    g.fillStyle = '#a86a44';
    g.fillRect(0, 545, tileW, 145 + floorDepth);
    for (let y = 557; y < 690 + floorDepth; y += 38) {
      for (let x = (Math.floor(y / 38) % 2) * 40; x < tileW; x += 80) {
        ol(g, (Math.floor(x / 80 + y / 38) % 2) ? '#d59d5b' : '#a86a44', poly([[x,y],[x+39,y],[x+79,y+37],[x+40,y+37]]), 2);
        line(g, x+7, y+5, x+37, y+5, 2, '#f0bd75');
      }
    }
    line(g, 0, 545, tileW, 545, 7, '#f1ce82');
  });
  const hall = stage.scene.add.tileSprite(0, -ground, stage.worldW, ground + floorDepth, key).setOrigin(0, 0);
  stage.add('back', hall);
}

/** Ballroom guests alternate between a gentle clap and a welcoming palm wave. */
export function palaceGuest(wave: boolean): PartSpec {
  const w = 174, h = 220;
  return spec(`faery:palace-guest:${wave ? 'wave' : 'clap'}`, w, h, (g) => {
    // Feet and legs.
    ol(g, '#533d61', ell(86, 204, 38, 9), 3);
    ol(g, '#ecc09a', rr(60, 170, 20, 35, 8), 3);
    ol(g, '#ecc09a', rr(94, 170, 20, 35, 8), 3);
    ol(g, '#784d80', (c) => { c.moveTo(48, 107); c.quadraticCurveTo(85, 93, 123, 109); c.lineTo(134, 186); c.quadraticCurveTo(85, 203, 37, 184); c.closePath(); }, 4);
    fl(g, '#f3c777', poly([[50,111],[83,132],[120,109],[117,121],[84,144],[54,125]]));
    // Neck and warm, open face; two eyes and smile read clearly at side-stage scale.
    ol(g, '#e9b88f', rr(75, 82, 27, 35, 9), 3);
    ol(g, '#e9b88f', ell(87, 65, 36, 42), 4);
    ol(g, '#714765', (c) => { c.moveTo(54, 67); c.quadraticCurveTo(50, 24, 87, 22); c.quadraticCurveTo(121, 25, 123, 65); c.lineTo(113, 55); c.quadraticCurveTo(91, 43, 71, 56); c.closePath(); }, 4);
    for (const x of [75, 98]) { fl(g, '#fff9eb', ell(x, 67, 7, 9)); fl(g, INK, circ(x+2, 68, 4)); fl(g, '#fff', circ(x+3, 66, 1.5)); }
    fl(g, '#e78c88', ell(68, 82, 7, 4)); fl(g, '#e78c88', ell(106, 82, 7, 4));
    g.beginPath(); g.moveTo(78, 84); g.quadraticCurveTo(88, 94, 100, 83); g.strokeStyle = '#9d4f62'; g.lineWidth = 3; g.stroke();
    // Sleeves and hands, with pose variation kept in the baked texture.
    ol(g, '#9a6caa', ell(49, 126, 17, 19, -0.3), 3);
    ol(g, '#9a6caa', ell(125, 126, 17, 19, 0.3), 3);
    if (wave) {
      ol(g, '#ecc09a', (c) => { c.moveTo(43, 135); c.quadraticCurveTo(27, 106, 34, 76); c.lineTo(39, 52); c.quadraticCurveTo(43, 47, 46, 54); c.lineTo(45, 78); c.lineTo(53, 58); c.quadraticCurveTo(58, 54, 59, 62); c.lineTo(54, 85); c.quadraticCurveTo(65, 103, 62, 124); c.closePath(); }, 3);
      ol(g, '#ecc09a', ell(130, 142, 12, 9), 3);
    } else {
      ol(g, '#ecc09a', ell(69, 111, 12, 9), 3);
      ol(g, '#ecc09a', ell(105, 111, 12, 9), 3);
      line(g, 76, 109, 82, 103, 3, '#c98573'); line(g, 98, 103, 104, 109, 3, '#c98573');
    }
    // Small gold brooch and pearl accents.
    ol(g, '#ffe6a2', circ(86, 151, 8), 3);
    fl(g, '#fff5d3', circ(84, 149, 2.5));
  }, w / 2, h);
}

/** Tiny clear glass slipper on a jewel-toned velvet plinth. */
export function slipperDisplay(): PartSpec {
  const w = 150, h = 160;
  return spec('faery:palace-slipper-display', w, h, (g) => {
    ol(g, '#684b76', (c) => { c.moveTo(24, 127); c.lineTo(127, 127); c.lineTo(140, 151); c.lineTo(10, 151); c.closePath(); }, 5);
    ol(g, vGradient(g, 24, '#bb76a0', '#784d83'), rr(18, 115, 114, 27, 8), 4);
    line(g, 29, 122, 121, 122, 3, '#f3c4da');
    ol(g, '#d9f8ff', (c) => {
      c.moveTo(40, 111); c.lineTo(43, 96); c.quadraticCurveTo(55, 83, 72, 72);
      c.lineTo(89, 48); c.quadraticCurveTo(97, 41, 103, 53); c.lineTo(96, 78);
      c.quadraticCurveTo(105, 90, 126, 101); c.quadraticCurveTo(133, 109, 122, 114);
      c.lineTo(51, 117); c.quadraticCurveTo(39, 117, 40, 111); c.closePath();
    }, 4);
    fl(g, '#ffffffb8', poly([[48,105],[62,91],[78,82],[69,105]]));
    fl(g, '#8ce4f0a8', poly([[84,83],[96,59],[94,85],[114,103],[86,102]]));
    line(g, 51, 111, 116, 108, 3, '#fff');
    ol(g, '#f7d9f1', circ(95, 54, 8), 3);
    fl(g, '#fff', circ(92, 51, 3));
    for (const [x,y] of [[29,99],[128,83],[67,55]] as const) fl(g, '#fff0b8', circ(x,y,3));
  }, w / 2, h);
}

/** Freestanding gilded arch with a deep, empty passage for the arrival beat. */
export function palaceGate(): PartSpec {
  const w = 340, h = 420;
  return spec('faery:palace-gate', w, h, (g) => {
    const outer = (c: CanvasRenderingContext2D) => {
      c.moveTo(22, 410); c.lineTo(22, 170); c.quadraticCurveTo(22, 28, 170, 28);
      c.quadraticCurveTo(318, 28, 318, 170); c.lineTo(318, 410); c.closePath();
    };
    ol(g, vGradient(g, 410, '#ffe39a', '#bb7940', [0.55, '#f2c768']), outer, 7);
    const opening = (c: CanvasRenderingContext2D) => {
      c.moveTo(67, 410); c.lineTo(67, 177); c.quadraticCurveTo(67, 76, 170, 76);
      c.quadraticCurveTo(273, 76, 273, 177); c.lineTo(273, 410); c.closePath();
    };
    ol(g, vGradient(g, 330, '#191b3b', '#302746', [0.7, '#3c3152']), opening, 5);
    // A small pool of distant moonlight keeps the passage readable as open space.
    fl(g, '#87749b66', (c) => { c.moveTo(83, 366); c.quadraticCurveTo(170, 336, 257, 366); c.lineTo(257, 408); c.lineTo(83,408); c.closePath(); });
    ol(g, '#fff0bc', (c) => { c.moveTo(133, 30); c.quadraticCurveTo(170, 11, 207, 30); c.lineTo(197, 47); c.lineTo(143, 47); c.closePath(); }, 4);
    ol(g, '#dd9a56', rr(8, 397, 324, 18, 6), 4);
    for (const x of [40, 300]) {
      ol(g, '#f8d781', circ(x, 204, 13), 4);
      fl(g, '#fff0bb', circ(x-3, 201, 4));
      line(g, x, 220, x, 382, 4, '#fff0bb');
    }
  }, w / 2, h);
}
