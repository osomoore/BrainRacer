/** Shape drawings for the panel pieces (walls, ground, steps, ramp marks, plates, fx). Pure Canvas 2D. */
import { C, type DrawFn, type G, INK, circle, ell, fillOl, gloss, poly, rrPath, star, vGrad } from './kit';

/** A toy block: rounded, thick outline, top-left highlight, one stud dot. */
const block = (a: string, b: string, dot: string): DrawFn => (g, w, h) => {
  rrPath(g, 5, 5, w - 10, h - 10, 14); fillOl(g, vGrad(g, 0, h, [[0, a], [1, b]]), 6);
  g.save(); rrPath(g, 5, 5, w - 10, h - 10, 14); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.30)'; g.fillRect(8, 8, w * 0.22, h);
  g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(8, h - 28, w, 24);
  g.restore();
  circle(g, w / 2, h / 2, Math.min(w, h) * 0.17); fillOl(g, dot, 4);
  gloss(g, w * 0.3, h * 0.24, w * 0.14, h * 0.06, 0.55);
};

export const drawWallEntryA = block(C.wallEntryA, '#1d4ed8', '#bfdbfe');
export const drawWallEntryB = block(C.wallEntryB, '#2563eb', '#dbeafe');
export const drawWallExitA = block(C.wallExitA, '#b91c1c', '#fecaca');
export const drawWallExitB = block(C.wallExitB, '#dc2626', '#fee2e2');

export const drawWallBase: DrawFn = (g, w, h) => {
  g.fillStyle = '#3a3358'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2b2545'; g.fillRect(0, h * 0.45, w, h * 0.1);
  g.fillStyle = INK; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(10, 0, w * 0.2, h);
};

export const drawWallCap: DrawFn = (g, w, h) => {
  rrPath(g, 5, 5, w - 10, h - 10, 18); fillOl(g, vGrad(g, 0, h, [[0, '#fde68a'], [1, '#f59e0b']]), 6);
  gloss(g, w * 0.3, h * 0.3, w * 0.2, h * 0.1, 0.6);
};

/** Gate frame bar (sill or lintel; the art stretches it to the wall width and draws it 12 px thick): hazard stripes. */
export const drawOpeningFrame: DrawFn = (g, w, h) => {
  rrPath(g, 3, 4, w - 6, h - 8, 8); fillOl(g, vGrad(g, 0, h, [[0, '#fff59d'], [1, '#fbc02d']]), 6);
  g.save(); rrPath(g, 3, 4, w - 6, h - 8, 8); g.clip();
  g.fillStyle = 'rgba(27,27,58,0.6)';
  for (let x = -h; x < w + h; x += 26) { poly(g, [[x, 0], [x + 12, 0], [x + 2, h], [x - 10, h]]); g.fill(); }
  g.restore();
};

/** Size of the target-ring textures; the ring's clear inner height is `RING_TEX.inner` (the art scales it to the opening). */
export const RING_TEX = { w: 160, h: 260, inner: 200, rx: 60, ry: 109, band: 22 } as const;

/** One half of the target ring around the end-gate opening (red / white stripes, thick outline). `near` = left half (drawn in front of the car). */
const ringHalf = (near: boolean): DrawFn => (g, w, h) => {
  const cx = w / 2, cy = h / 2, { rx, ry, band } = RING_TEX;
  const a0 = near ? Math.PI / 2 : -Math.PI / 2, a1 = a0 + Math.PI;
  if (!near) {
    // soft glowing target disc inside the ring (behind the car)
    const gr = g.createRadialGradient(cx, cy, 6, cx, cy, ry - band / 2);
    gr.addColorStop(0, 'rgba(255,241,118,0.55)'); gr.addColorStop(1, 'rgba(255,241,118,0.12)');
    g.fillStyle = gr; ell(g, cx, cy, rx - band / 2, ry - band / 2); g.fill();
  }
  g.lineCap = 'butt';
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0, a1); g.lineWidth = band + 10; g.strokeStyle = INK; g.stroke();
  const n = 8;
  for (let i = 0; i < n; i++) {
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n + 0.01);
    g.lineWidth = band; g.strokeStyle = i % 2 ? '#ffffff' : '#ff3b3b'; g.stroke();
  }
  g.beginPath(); g.ellipse(cx, cy, rx - band / 2 + 1, ry - band / 2 + 1, 0, a0, a1); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke();
};
export const drawRingBack = ringHalf(false);
export const drawRingFront = ringHalf(true);

export const drawOpeningGlow: DrawFn = (g, w, h) => {
  g.save();
  g.shadowColor = C.glow; g.shadowBlur = 26;
  rrPath(g, 28, 28, w - 56, h - 56, 22); g.lineWidth = 16; g.strokeStyle = C.glow; g.stroke();
  g.shadowBlur = 0; g.lineWidth = 8; g.strokeStyle = '#ffffff'; g.stroke();
  g.restore();
};

export const drawGroundDirt: DrawFn = (g, w, h) => {
  g.fillStyle = C.dirtA; g.fillRect(0, 0, w, h);
  g.fillStyle = C.dirtB;
  for (const [x, y, r] of [[40, 50, 16], [150, 30, 11], [210, 110, 18], [90, 150, 13], [30, 215, 14], [170, 200, 17], [120, 100, 9]] as const) { ell(g, x, y, r * 1.4, r); g.fill(); }
  g.fillStyle = '#c9985f';
  for (const [x, y, r] of [[70, 90, 6], [190, 60, 5], [140, 170, 7], [50, 130, 5], [225, 225, 6]] as const) { circle(g, x, y, r); g.fill(); }
};

export const drawGroundDeep: DrawFn = (g, w, h) => {
  g.fillStyle = C.dirtDeep; g.fillRect(0, 0, w, h);
  g.fillStyle = '#3a2716';
  for (const [x, y, r] of [[16, 18, 8], [44, 40, 10], [20, 50, 6]] as const) { ell(g, x, y, r * 1.4, r); g.fill(); }
};

/** Toy-track strip (tileable along x): orange band, light edge stripe on top, dashed centre, dark lower edge. */
export const drawGroundStrip: DrawFn = (g, w, h) => {
  g.fillStyle = C.track; g.fillRect(0, 0, w, h);
  g.fillStyle = C.trackDark; g.fillRect(0, h * 0.72, w, h * 0.28);
  g.fillStyle = C.trackEdge; g.fillRect(0, h * 0.12, w, h * 0.16);
  g.fillStyle = '#ffffff'; g.fillRect(w * 0.3, h * 0.42, w * 0.4, h * 0.14);
  g.fillStyle = INK; g.fillRect(0, 0, w, h * 0.1); g.fillRect(0, h * 0.9, w, h * 0.1);
};

/** A stair block (stretched to the tread width): two colours, a countable dot on the face. */
const step = (fill: string, dark: string): DrawFn => (g, w, h) => {
  rrPath(g, 4, 4, w - 8, h - 8, 12); fillOl(g, vGrad(g, 0, h, [[0, fill], [1, dark]]), 6);
  g.save(); rrPath(g, 4, 4, w - 8, h - 8, 12); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(6, 6, w, h * 0.16);
  g.restore();
  circle(g, w / 2, h * 0.58, h * 0.17); fillOl(g, '#ffffff', 5);
};
export const drawStepA = step(C.stairA, '#f59f00');
export const drawStepB = step(C.stairB, '#1c7ed6');

/** Chevron painted on a ramp (points right, +x). */
export const drawRampChevron: DrawFn = (g, w, h) => {
  poly(g, [[6, 6], [w * 0.45, 6], [w - 6, h / 2], [w * 0.45, h - 6], [6, h - 6], [w * 0.32, h / 2]]); fillOl(g, '#fff3b0', 5);
};
/** Bolder double arrow for the jump kicker. */
export const drawKickerArrow: DrawFn = (g, w, h) => {
  for (const ox of [0, w * 0.36]) { poly(g, [[6 + ox, 6], [w * 0.4 + ox, 6], [w * 0.62 + ox, h / 2], [w * 0.4 + ox, h - 6], [6 + ox, h - 6], [w * 0.22 + ox, h / 2]]); fillOl(g, '#ff6b6b', 5); }
};

/** Ramp-label plate (nine-slice, corners 32): yellow with outline. */
export const drawBadgePlate: DrawFn = (g, w, h) => {
  rrPath(g, 5, 5, w - 10, h - 10, 30); fillOl(g, vGrad(g, 0, h, [[0, '#fff3b0'], [0.5, C.badge], [1, '#f59f00']]), 7);
  gloss(g, w * 0.3, h * 0.2, w * 0.2, h * 0.07, 0.6);
};
export const drawBadgeOpening: DrawFn = (g, w, h) => {
  rrPath(g, 5, 5, w - 10, h - 10, 30); fillOl(g, vGrad(g, 0, h, [[0, '#b9f6ca'], [0.5, '#69db7c'], [1, '#2f9e44']]), 7);
  gloss(g, w * 0.3, h * 0.2, w * 0.2, h * 0.07, 0.6);
};
/** Start-value plate (blue). */
export const drawBadgeStart: DrawFn = (g, w, h) => {
  rrPath(g, 5, 5, w - 10, h - 10, 30); fillOl(g, vGrad(g, 0, h, [[0, '#d0ebff'], [0.5, '#74c0fc'], [1, '#1c7ed6']]), 7);
  gloss(g, w * 0.3, h * 0.2, w * 0.2, h * 0.07, 0.6);
};
export const drawBadgeTailStart: DrawFn = (g, w, h) => {
  poly(g, [[6, 6], [w - 6, 6], [w / 2, h - 6]]); fillOl(g, '#74c0fc', 6);
};
/** Glow frame behind a plate the player is adjusting (nine-slice, corners 40). */
export const drawBadgeGlow: DrawFn = (g, w, h) => {
  g.save();
  g.shadowColor = C.glow; g.shadowBlur = 24;
  rrPath(g, 34, 34, w - 68, h - 68, 26); g.lineWidth = 16; g.strokeStyle = C.glow; g.stroke();
  g.shadowBlur = 0; g.lineWidth = 8; g.strokeStyle = '#ffffff'; g.stroke();
  g.restore();
};
/** Small triangle pointing down (+ the opening plate's pointer). */
export const drawBadgeTail: DrawFn = (g, w, h) => {
  poly(g, [[6, 6], [w - 6, 6], [w / 2, h - 6]]); fillOl(g, '#69db7c', 6);
};

// ---------------------------------------------------------------- fx particles (white, tinted at runtime)

export const drawFxPuff: DrawFn = (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
};
export const drawFxCrumb: DrawFn = (g, w, h) => { rrPath(g, 3, 3, w - 6, h - 6, 6); fillOl(g, '#ffffff', 4); };
export const drawFxStar: DrawFn = (g, w, h) => { star(g, w / 2, h / 2, w * 0.46, w * 0.2); fillOl(g, '#ffffff', 4, '#e0e0e0'); };
export const drawFxFlake: DrawFn = (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
};
export const drawFxDrop: DrawFn = (g, w, h) => {
  g.beginPath(); g.moveTo(w / 2, 3); g.bezierCurveTo(w * 0.95, h * 0.55, w * 0.85, h - 4, w / 2, h - 4); g.bezierCurveTo(w * 0.15, h - 4, w * 0.05, h * 0.55, w / 2, 3);
  g.closePath(); fillOl(g, '#ffffff', 3, '#cfe8ff'); gloss(g, w * 0.38, h * 0.6, w * 0.1, h * 0.14, 0.8);
};
export const drawFxBlob: DrawFn = (g, w, h) => {
  g.beginPath();
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2, r = (w / 2 - 4) * (0.72 + 0.28 * Math.sin(i * 2.3 + 1)); const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.closePath(); fillOl(g, '#ffffff', 4, '#d0d0d0');
};
export const drawFxRing: DrawFn = (g, w, h) => { ell(g, w / 2, h / 2, w / 2 - 6, h / 2 - 6); g.lineWidth = 7; g.strokeStyle = '#ffffff'; g.stroke(); };
export type { G };

/** Thin tapered speed streak (white, fades to the left). */
export const drawFxStreak: DrawFn = (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = gr; poly(g, [[0, h / 2], [w * 0.2, 2], [w - 4, h * 0.3], [w, h / 2], [w - 4, h * 0.7], [w * 0.2, h - 2]]); g.fill();
};
/** Tiny confetti paper strip. */
export const drawFxPaper: DrawFn = (g, w, h) => { rrPath(g, 2, 2, w - 4, h - 4, 3); fillOl(g, '#ffffff', 2, '#d0d0d0'); };

// ---------------------------------------------------------------- transition art

/** Big speed chevron pointing right (booster arch, booster strip). */
export const drawTransChevron: DrawFn = (g, w, h) => {
  poly(g, [[6, 6], [w * 0.5, 6], [w - 6, h / 2], [w * 0.5, h - 6], [6, h - 6], [w * 0.34, h / 2]]); fillOl(g, vGrad(g, 0, h, [[0, '#fff566'], [1, '#ffb300']]), 6);
  gloss(g, w * 0.4, h * 0.26, w * 0.16, h * 0.07, 0.6);
};
/** Booster strip lying on the track (stretches to the strip length): bright lime with dark chevrons. */
export const drawBoostMat: DrawFn = (g, w, h) => {
  rrPath(g, 3, 3, w - 6, h - 6, 10); fillOl(g, vGrad(g, 0, h, [[0, '#e8ff6b'], [1, '#69db00']]), 5);
  g.save(); rrPath(g, 3, 3, w - 6, h - 6, 10); g.clip();
  g.fillStyle = 'rgba(27,27,58,0.8)';
  for (let x = -h; x < w + h; x += 44) { poly(g, [[x, 4], [x + 14, 4], [x + 14 + h * 0.4, h / 2], [x + 14, h - 4], [x, h - 4], [x + h * 0.4, h / 2]]); g.fill(); }
  g.restore();
};
/** Hazard stripes (tileable along x): yellow / dark diagonals, for pit floors. */
export const drawHazard: DrawFn = (g, w, h) => {
  g.fillStyle = '#ffd43b'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(27,27,58,0.85)';
  for (let x = -h; x < w + h; x += w / 2) { poly(g, [[x, h], [x + w / 4, h], [x + w / 4 + h, 0], [x + h, 0]]); g.fill(); }
};

/** Cannon barrel pointing right (the muzzle flares at the right edge); rotated to the launch angle in the scene. */
export const drawCannonBarrel: DrawFn = (g, w, h) => {
  poly(g, [[6, h * 0.2], [w * 0.8, h * 0.12], [w - 6, h * 0.02], [w - 6, h * 0.98], [w * 0.8, h * 0.88], [6, h * 0.8]]);
  fillOl(g, vGrad(g, 0, h, [[0, '#8a93b8'], [0.5, '#4b5378'], [1, '#2c3150']]), 6);
  for (const x of [0.3, 0.55]) { rrPath(g, w * x, h * 0.1, 16, h * 0.8, 6); fillOl(g, '#ffd43b', 4); }
  rrPath(g, w - 22, 2, 18, h - 4, 8); fillOl(g, '#ffb300', 5);
  gloss(g, w * 0.4, h * 0.26, w * 0.2, h * 0.06, 0.55);
};
/** Cannon carriage: a red wooden cradle on a big wheel. */
export const drawCannonBase: DrawFn = (g, w, h) => {
  poly(g, [[8, h - 8], [w * 0.3, h * 0.3], [w * 0.7, h * 0.3], [w - 8, h - 8]]); fillOl(g, vGrad(g, 0, h, [[0, '#ef4444'], [1, '#b91c1c']]), 6);
  circle(g, w / 2, h * 0.62, h * 0.34); fillOl(g, vGrad(g, 0, h, [[0, '#fde68a'], [1, '#f59e0b']]), 6);
  circle(g, w / 2, h * 0.62, h * 0.1); fillOl(g, '#4b5378', 4);
};
