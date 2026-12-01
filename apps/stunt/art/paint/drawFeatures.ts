/**
 * Shape drawings for the stunt features. Every `back`/`front` piece has the ground line at its bottom edge
 * (loop: 40 px above the bottom), so art places them by their bottom-centre.
 */
import { STUNT_ART } from '../../config';
import { type DrawFn, type G, INK, circle, ell, fillOl, gloss, poly, rrPath, star, vGrad } from './kit';

/** `ground` = y of the car's path at the ring bottom (inner edge of the track, radius `path` from the centre). */
export const LOOP_TEX = { w: 440, h: 440, cx: 220, cy: 220, path: 171, ground: 391 } as const;

/** Loop-the-loop. `inner` radius = the car's path radius (config loopRadius is applied by scaling in art). */
export const drawLoopBack: DrawFn = (g, w) => {
  const { cx, cy } = LOOP_TEX, R = 170;
  g.save(); g.beginPath(); g.rect(0, 0, w, LOOP_TEX.ground + 14); g.clip();
  // tube interior
  circle(g, cx, cy, R); g.fillStyle = 'rgba(190,225,255,0.55)'; g.fill();
  // track ring (orange, outlined)
  circle(g, cx, cy, R + 14); g.lineWidth = 36; g.strokeStyle = INK; g.stroke();
  circle(g, cx, cy, R + 14); g.lineWidth = 26; g.strokeStyle = '#ff9f1c'; g.stroke();
  circle(g, cx, cy, R + 4); g.lineWidth = 6; g.strokeStyle = '#fff3b0'; g.stroke();
  g.setLineDash([22, 26]); circle(g, cx, cy, R + 20); g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke(); g.setLineDash([]);
  g.restore();
};
export const drawLoopFront: DrawFn = (g) => {
  const { cx, cy } = LOOP_TEX, R = 170;
  g.save(); g.beginPath(); g.rect(0, 0, 440, LOOP_TEX.ground + 14); g.clip();
  circle(g, cx, cy, R); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill();
  g.lineCap = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.beginPath(); g.arc(cx, cy, R - 18, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
  g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R - 18, Math.PI * 1.52, Math.PI * 1.6); g.stroke();
  circle(g, cx, cy, R + 1); g.lineWidth = 5; g.strokeStyle = 'rgba(27,27,58,0.8)'; g.stroke();
  g.restore();
  // support legs
  for (const x of [cx - 120, cx + 120]) { g.fillStyle = INK; g.fillRect(x - 9, LOOP_TEX.ground - 8, 18, 12); }
};

const bumpyTop = (g: G, w: number, base: number, amp: number, n: number, bottom: number): void => {
  g.beginPath(); g.moveTo(0, bottom); g.lineTo(0, base);
  for (let i = 0; i < n; i++) {
    const x0 = (w * i) / n, x1 = (w * (i + 1)) / n, k = 0.55 + 0.45 * Math.sin(i * 1.9 + 0.7);
    g.bezierCurveTo(x0 + (x1 - x0) * 0.2, base - amp * k * 1.35, x1 - (x1 - x0) * 0.2, base - amp * k * 1.35, x1, base - (i === n - 1 ? 0 : amp * 0.15 * k));
  }
  g.lineTo(w, bottom); g.closePath();
};

const snow = (top: number, base: number): DrawFn => (g, w, h) => {
  bumpyTop(g, w, base, base - top, 5, h); fillOl(g, vGrad(g, top, h, [[0, '#ffffff'], [0.6, '#eaf4ff'], [1, '#bcd9f5']]), 6);
  gloss(g, w * 0.3, top + 24, 48, 10, 0.8); gloss(g, w * 0.68, top + 34, 34, 8, 0.8);
};
export const drawSnowBack = snow(8, 70);
export const drawSnowFront = snow(52, 100);

// ---------------------------------------------------------------- pools (water / mud fill the dip in the ground)
/** Seamless (horizontally) translucent water body: soft light streaks and a few bubbles. The pool code adds a depth gradient. */
export const drawWaterBody: DrawFn = (g, w, h) => {
  g.fillStyle = 'rgba(34,128,228,0.80)'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.20)';
  for (const [fx, fy, rx] of [[0.2, 0.2, 34], [0.65, 0.42, 44], [0.35, 0.7, 30], [0.85, 0.85, 36]] as const) {
    for (const dx of [-w, 0, w]) { ell(g, w * fx + dx, h * fy, rx, 4); g.fill(); }
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
  for (const [fx, fy, r] of [[0.1, 0.55, 6], [0.5, 0.15, 5], [0.78, 0.62, 7], [0.42, 0.9, 5]] as const) { circle(g, w * fx, h * fy, r); g.stroke(); }
};
/** Seamless glossy mud: nearly opaque brown with darker swirls, bubbles and shine. */
export const drawMudBody: DrawFn = (g, w, h) => {
  g.fillStyle = 'rgba(88,48,22,0.97)'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(40,20,8,0.40)';
  for (const [fx, fy, rx, ry] of [[0.18, 0.3, 30, 9], [0.6, 0.55, 40, 11], [0.9, 0.2, 26, 8], [0.4, 0.85, 34, 9]] as const) {
    for (const dx of [-w, 0, w]) { ell(g, w * fx + dx, h * fy, rx, ry); g.fill(); }
  }
  g.fillStyle = 'rgba(255,220,170,0.38)';
  for (const [fx, fy, rx] of [[0.3, 0.12, 22], [0.75, 0.38, 28], [0.12, 0.7, 18]] as const) { for (const dx of [-w, 0, w]) { ell(g, w * fx + dx, h * fy, rx, 4); g.fill(); } }
  g.strokeStyle = 'rgba(40,20,8,0.45)'; g.lineWidth = 4;
  for (const [fx, fy, r] of [[0.32, 0.5, 9], [0.68, 0.78, 11], [0.9, 0.55, 7]] as const) { circle(g, w * fx, h * fy, r); g.stroke(); circle(g, w * fx - r * 0.3, h * fy - r * 0.3, r * 0.25); g.fillStyle = 'rgba(255,230,190,0.6)'; g.fill(); }
};
/** Row of light wave crests (tile along x): scrolled under the pool surface for a gentle shimmer. */
export const drawWaterWave: DrawFn = (g, w, h) => {
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [dy, a, wd] of [[0.3, 0.8, 5], [0.72, 0.45, 4]] as const) {
    g.beginPath();
    for (let x = -8; x <= w + 8; x += 4) { const y = h * dy + Math.sin((x / w) * Math.PI * 4 + dy * 3) * 3.5; x === -8 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.lineWidth = wd; g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke();
  }
};

export const HOOP_TEX = { w: 112, h: 256 } as const;
const HOOP_COLS = ['#ff4d6d', '#ffd43b', '#4dabf7', '#51cf66'];
const hoop = (frontHalf: boolean): DrawFn => (g, w, h) => {
  const cx = w / 2, cy = h / 2, rx = 26, ry = Math.min(h / 2 - 14, STUNT_ART.hoopHeightUnits * 45);
  g.save();
  if (frontHalf) { g.beginPath(); g.rect(0, 0, cx, h); g.clip(); }
  g.lineCap = 'round';
  const seg = 12;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2 + 0.03;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.lineWidth = 18; g.strokeStyle = INK; g.stroke();
  }
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2 + 0.03;
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.lineWidth = 10; g.strokeStyle = HOOP_COLS[i % HOOP_COLS.length]; g.stroke();
  }
  g.restore();
  // star-burst points on the rim
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4, x = cx + Math.cos(a) * (rx + 4), y = cy + Math.sin(a) * (ry + 4);
    if (frontHalf && x > cx) continue;
    star(g, x, y, 13, 6); fillOl(g, '#fff176', 3);
  }
};
export const drawHoopBack = hoop(false);
export const drawHoopFront = hoop(true);

// ---------------------------------------------------------------- bounce pad
/** Spring box sunk into the track: dark pit, orange rim, three coils. Top edge = the track line. */
export const drawPadBase: DrawFn = (g, w, h) => {
  rrPath(g, 4, -12, w - 8, h + 8, 12); fillOl(g, vGrad(g, 0, h, [[0, '#3a3358'], [1, '#1b1b3a']]), 6);
  g.save(); rrPath(g, 4, -12, w - 8, h + 8, 12); g.clip();
  g.fillStyle = '#ff9f1c'; g.fillRect(0, 0, w, 12); g.fillStyle = INK; g.fillRect(0, 11, w, 4);
  g.restore();
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const cx of [w * 0.22, w * 0.5, w * 0.78]) {
    g.beginPath(); g.moveTo(cx - 14, 18);
    for (let i = 0; i < 5; i++) { g.lineTo(cx + 14, 18 + i * 11 + 5); g.lineTo(cx - 14, 18 + i * 11 + 11); }
    g.lineWidth = 11; g.strokeStyle = INK; g.stroke(); g.lineWidth = 6; g.strokeStyle = '#dfe9f3'; g.stroke();
  }
};
/** Springy red dome with a yellow stripe (stretches to the pad width). Bottom edge = the track line. */
export const drawPadMat: DrawFn = (g, w, h) => {
  g.beginPath(); g.moveTo(6, h - 3); g.bezierCurveTo(w * 0.16, 1, w * 0.84, 1, w - 6, h - 3); g.closePath();
  fillOl(g, vGrad(g, 0, h, [[0, '#ff8787'], [1, '#e03131']]), 6);
  g.save(); g.beginPath(); g.moveTo(6, h - 3); g.bezierCurveTo(w * 0.16, 1, w * 0.84, 1, w - 6, h - 3); g.closePath(); g.clip();
  g.fillStyle = '#ffd43b'; for (let x = 16; x < w; x += 44) { poly(g, [[x, 0], [x + 14, 0], [x + 4, h], [x - 10, h]]); g.fill(); }
  g.restore();
  gloss(g, w * 0.3, h * 0.32, w * 0.12, 3, 0.7);
};
/** Little double up-chevron floating over the pad. */
export const drawPadArrow: DrawFn = (g, w, h) => {
  for (const oy of [0, h * 0.42]) { poly(g, [[w / 2, 4 + oy], [w - 4, h * 0.38 + oy], [w * 0.72, h * 0.38 + oy], [w / 2, h * 0.2 + oy], [w * 0.28, h * 0.38 + oy], [4, h * 0.38 + oy]]); fillOl(g, '#ffd43b', 5); }
};

// ---------------------------------------------------------------- decorations
/** Pennant flag on a pole. Pole foot at (11, h - 6). */
export const drawFlag: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(6, 6, 10, h - 14);
  g.fillStyle = '#f1f3f5'; g.fillRect(8.5, 8, 5, h - 18);
  poly(g, [[14, 10], [w - 6, 24], [14, 44]]); fillOl(g, '#ff4d6d', 5);
  g.save(); poly(g, [[14, 10], [w - 6, 24], [14, 44]]); g.clip(); g.fillStyle = '#ffd43b'; poly(g, [[28, 0], [38, 0], [30, 60], [20, 60]]); g.fill(); g.restore();
  ell(g, 11, h - 8, 12, 6); fillOl(g, '#4b4b6b', 4);
};
/** Traffic cone with a white band. */
export const drawCone: DrawFn = (g, w, h) => {
  poly(g, [[w / 2, 4], [w * 0.8, h - 8], [w * 0.2, h - 8]]); fillOl(g, '#ff922b', 5);
  g.save(); poly(g, [[w / 2, 4], [w * 0.8, h - 8], [w * 0.2, h - 8]]); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(0, h * 0.42, w, h * 0.17); g.restore();
  rrPath(g, 4, h - 14, w - 8, 10, 4); fillOl(g, '#e8590c', 4);
};
/** Arrow sign on a post: "jump this way". */
export const drawSign: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(w / 2 - 7, h * 0.4, 14, h * 0.58);
  g.fillStyle = '#cfd8dc'; g.fillRect(w / 2 - 4, h * 0.4, 8, h * 0.58);
  rrPath(g, 4, 4, w - 8, h * 0.5, 14); fillOl(g, vGrad(g, 0, h * 0.5, [[0, '#74c0fc'], [1, '#1c7ed6']]), 6);
  poly(g, [[w * 0.2, h * 0.17], [w * 0.52, h * 0.17], [w * 0.52, h * 0.09], [w * 0.82, h * 0.27], [w * 0.52, h * 0.45], [w * 0.52, h * 0.37], [w * 0.2, h * 0.37]]); fillOl(g, '#ffffff', 4);
};

// ---------------------------------------------------------------- trackside dressing
/** One garland section: a sagging string from the top-left to the top-right corner with three pennants. */
export const drawBunting: DrawFn = (g, w, h) => {
  const cols = ['#ff4d6d', '#ffd43b', '#4dabf7', '#51cf66'];
  g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(w / 2, 22, w, 6); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  for (let i = 0; i < 3; i++) {
    const u = (i + 0.5) / 3, x = w * u, y = 6 + 16 * 2 * u * (1 - u) * 0.9 + 1;
    poly(g, [[x - 16, y], [x + 16, y], [x, y + 30]]); fillOl(g, cols[i % cols.length], 4);
    g.save(); poly(g, [[x - 16, y], [x + 16, y], [x, y + 30]]); g.clip(); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x - 16, y + 7, 32, 6); g.restore();
  }
  void h;
};

// ---------------------------------------------------------------- flip ramp + wire trick
/** Big round sign on a post with a looping (backflip) arrow: marks the flip ramp. 128 x 160. */
export const drawFlipSign: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(w / 2 - 8, h * 0.52, 16, h * 0.46);
  g.fillStyle = '#cfd8dc'; g.fillRect(w / 2 - 5, h * 0.52, 10, h * 0.46);
  const cx = w / 2, cy = h * 0.34, R = w * 0.44;
  circle(g, cx, cy, R); fillOl(g, vGrad(g, cy - R, cy + R, [[0, '#da77f2'], [1, '#7048e8']]), 7);
  circle(g, cx, cy, R - 12); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.stroke();
  // circular arrow (almost a full turn) with a head
  g.lineCap = 'round'; g.lineWidth = 14;
  g.beginPath(); g.arc(cx, cy, R * 0.5, Math.PI * 0.15, Math.PI * 1.75); g.strokeStyle = INK; g.lineWidth = 20; g.stroke();
  g.beginPath(); g.arc(cx, cy, R * 0.5, Math.PI * 0.15, Math.PI * 1.75); g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.stroke();
  const a = Math.PI * 1.75, hx = cx + Math.cos(a) * R * 0.5, hy = cy + Math.sin(a) * R * 0.5;
  poly(g, [[hx - 4, hy - 22], [hx + 26, hy + 8], [hx - 14, hy + 14]]); fillOl(g, '#ffd43b', 4);
  gloss(g, cx - R * 0.35, cy - R * 0.55, R * 0.3, R * 0.12, 0.5);
};

/** Tall striped pole with a star on top, flanks the flip lip. 48 x 192. */
export const drawFlipPole: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(w / 2 - 8, 40, 16, h - 40);
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#be4bdb'; g.fillRect(w / 2 - 5, 44 + i * 16, 10, 16); }
  g.fillStyle = INK; g.fillRect(w / 2 - 12, h - 8, 24, 8);
  star(g, w / 2, 24, 22, 10); fillOl(g, '#ffd43b', 5);
  gloss(g, w / 2 - 6, 18, 6, 4, 0.7);
};

/** Wire post: stout pole with a yellow ring hook on top. 40 x 160 (cable anchor at the top centre, y = 14). */
export const drawWirePost: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(w / 2 - 10, 20, 20, h - 20);
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff6b6b'; g.fillRect(w / 2 - 6, 24 + i * 16.5, 12, 16.5); }
  g.fillStyle = INK; g.fillRect(2, h - 10, w - 4, 10);
  circle(g, w / 2, 14, 11); g.lineWidth = 9; g.strokeStyle = INK; g.stroke();
  circle(g, w / 2, 14, 11); g.lineWidth = 4.5; g.strokeStyle = '#ffd43b'; g.stroke();
};

/** One cable span: dark outline, steel body, bright highlight; stretched along its length. 64 x 12. */
export const drawWireSpan: DrawFn = (g, w, h) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h);
  g.fillStyle = '#90a4ae'; g.fillRect(0, 2.5, w, h - 5);
  g.fillStyle = '#eceff1'; g.fillRect(0, 3.5, w, 2.5);
};
