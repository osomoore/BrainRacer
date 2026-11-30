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

const water = (surface: number, alpha: number): DrawFn => (g, w, h) => {
  g.beginPath(); g.moveTo(4, h);
  g.lineTo(4, surface + 8);
  for (let x = 4; x <= w - 4; x += 20) g.lineTo(x + 10, surface + ((x / 20) % 2 === 0 ? -5 : 5));
  g.lineTo(w - 4, surface + 8); g.lineTo(w - 4, h); g.closePath();
  g.fillStyle = vGrad(g, surface, h, [[0, `rgba(105,200,255,${alpha})`], [1, `rgba(20,110,220,${alpha})`]]); g.fill();
  g.lineWidth = 6; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.7)';
  for (const f of [0.12, 0.34, 0.58, 0.8]) { ell(g, w * f, surface + 16, 24, 4); g.fill(); }
};
export const drawWaterBack = water(34, 0.95);
export const drawWaterFront = water(52, 0.62);

const mud = (surface: number, shade: string, dark: string): DrawFn => (g, w, h) => {
  g.beginPath(); g.moveTo(4, h); g.lineTo(4, surface + 8);
  for (let x = 4; x <= w - 4; x += 36) g.quadraticCurveTo(x + 18, surface - 10, x + 36, surface + 6);
  g.lineTo(w - 4, h); g.closePath();
  fillOl(g, vGrad(g, surface, h, [[0, shade], [1, dark]]), 6);
  g.fillStyle = 'rgba(255,255,255,0.28)';
  for (const f of [0.18, 0.47, 0.76]) { ell(g, w * f, surface + 14, 22, 5); g.fill(); }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4;
  for (const [f, r] of [[0.3, 9], [0.6, 12], [0.88, 8]] as const) { circle(g, w * f, surface + 28, r); g.stroke(); }
};
export const drawMudBack = mud(28, '#8d5a34', '#5a3720');
export const drawMudFront = mud(40, '#7a4a28', '#4d2f1b');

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
