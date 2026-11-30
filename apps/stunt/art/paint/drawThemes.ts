/** Backdrop shape drawings: sky (gradient or tile), far band (tile along x) and a few props per theme. Low contrast. */
import type { ThemeId } from '../../core/types';
import { type DrawFn, type G, INK, circle, ell, fillOl, gloss, poly, rrPath, star, vGrad } from './kit';

export const THEME_IDS: readonly ThemeId[] = ['toyroom', 'desert', 'snowpeak', 'beach', 'night'];
/** toyroom wallpaper tiles both ways; the others are a gradient stretched over the area. */
export const SKY_TILED: Readonly<Record<ThemeId, boolean>> = { toyroom: true, desert: false, snowpeak: false, beach: false, night: false };
export const SKY_SIZE: Readonly<Record<ThemeId, readonly [number, number]>> = {
  toyroom: [256, 256], desert: [64, 512], snowpeak: [64, 512], beach: [64, 512], night: [64, 512],
};
export const FAR_SIZE = [512, 256] as const;
export const PROP_SIZE = 160;
export const PROP_NAMES = ['a', 'b', 'c'] as const;

/** Draw a horizontally periodic shape (copies at -w, 0, +w) so the tile is seamless. */
const wrap = (_g: G, w: number, fn: (dx: number) => void): void => { for (const dx of [-w, 0, w]) fn(dx); };

const skyGrad = (stops: [number, string][]): DrawFn => (g, w, h) => { g.fillStyle = vGrad(g, 0, h, stops); g.fillRect(0, 0, w, h); };

export const drawSky: Record<ThemeId, DrawFn> = {
  toyroom: (g, w, h) => {
    g.fillStyle = '#ffeec2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd98a'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 14, h);
    g.fillStyle = 'rgba(255,255,255,0.65)';
    for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 64) { circle(g, x + ((y / 64) % 2) * 0, y, 7); g.fill(); }
  },
  desert: skyGrad([[0, '#6ec6ff'], [0.55, '#ffe6a8'], [1, '#ffcf8a']]),
  snowpeak: skyGrad([[0, '#79b8ff'], [0.6, '#cfe8ff'], [1, '#eef7ff']]),
  beach: skyGrad([[0, '#4dc3ff'], [0.7, '#a9e6ff'], [1, '#e4f8ff']]),
  night: skyGrad([[0, '#0f1b4d'], [0.6, '#2d2a7a'], [1, '#5a3a8f']]),
};

const hills = (fill: string, line: string, amp: number, base: number): DrawFn => (g, w, h) => {
  wrap(g, w, (dx) => {
    g.beginPath(); g.moveTo(dx, h);
    for (let x = 0; x <= w; x += 16) g.lineTo(dx + x, base - amp * (0.5 + 0.5 * Math.sin((x / w) * Math.PI * 4 + 1)) - amp * 0.4 * Math.sin((x / w) * Math.PI * 6));
    g.lineTo(dx + w, h); g.closePath(); fillOl(g, fill, 5, line);
  });
};

export const drawFar: Record<ThemeId, DrawFn> = {
  toyroom: (g, w, h) => {
    // a long wooden shelf with a row of toy blocks, periodic in x
    g.fillStyle = '#c98a4b'; g.fillRect(0, h - 40, w, 22); g.fillStyle = INK; g.fillRect(0, h - 44, w, 5); g.fillRect(0, h - 19, w, 5);
    const cols = ['#ff6b6b', '#4dabf7', '#ffd43b', '#51cf66'];
    for (let i = 0; i < 8; i++) { const bx = i * 64 + 8; rrPath(g, bx, h - 44 - 50, 50, 50, 8); fillOl(g, cols[i % 4], 5); circle(g, bx + 25, h - 44 - 25, 9); fillOl(g, '#ffffffaa', 3); }
  },
  desert: (g, w, h) => {
    wrap(g, w, (dx) => {
      for (const [x, ww, hh, c] of [[60, 140, 110, '#e8a35b'], [300, 100, 150, '#dd9550'], [440, 120, 80, '#e8a35b']] as const) {
        poly(g, [[dx + x, h], [dx + x + 14, h - hh], [dx + x + ww - 14, h - hh], [dx + x + ww, h]]); fillOl(g, c, 5);
      }
    });
  },
  snowpeak: (g, w, h) => {
    wrap(g, w, (dx) => {
      for (const [x, ww, hh] of [[20, 220, 190], [250, 260, 150]] as const) {
        poly(g, [[dx + x, h], [dx + x + ww / 2, h - hh], [dx + x + ww, h]]); fillOl(g, '#9db8d9', 5);
        poly(g, [[dx + x + ww / 2, h - hh], [dx + x + ww / 2 + ww * 0.17, h - hh + hh * 0.3], [dx + x + ww / 2 - ww * 0.17, h - hh + hh * 0.3]]); fillOl(g, '#ffffff', 4);
      }
    });
  },
  beach: (g, w, h) => {
    g.fillStyle = '#35b6f0'; g.fillRect(0, h - 90, w, 90); g.fillStyle = INK; g.fillRect(0, h - 94, w, 5);
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 6; g.lineCap = 'round';
    wrap(g, w, (dx) => { for (const [x, y] of [[60, 50], [250, 30], [400, 62]] as const) { g.beginPath(); g.moveTo(dx + x, h - y); g.quadraticCurveTo(dx + x + 20, h - y - 14, dx + x + 40, h - y); g.quadraticCurveTo(dx + x + 60, h - y + 14, dx + x + 80, h - y); g.stroke(); } });
  },
  night: hills('#3b2f8f', '#1b1b3a', 70, 200),
};

const prop = (draw: (g: G, s: number) => void): DrawFn => (g, w) => draw(g, w);
const cloud = (g: G, s: number): void => { g.beginPath(); g.arc(s * 0.3, s * 0.62, s * 0.2, 0, 7); g.arc(s * 0.5, s * 0.5, s * 0.25, 0, 7); g.arc(s * 0.72, s * 0.62, s * 0.18, 0, 7); g.closePath(); fillOl(g, '#ffffff', 5, '#9fb8d9'); };
const sun = (g: G, s: number): void => { circle(g, s / 2, s / 2, s * 0.28); fillOl(g, '#ffd43b', 6); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s * 0.35, s / 2 + Math.sin(a) * s * 0.35); g.lineTo(s / 2 + Math.cos(a) * s * 0.46, s / 2 + Math.sin(a) * s * 0.46); g.lineWidth = 8; g.strokeStyle = '#ffb703'; g.stroke(); } };
const cactus = (g: G, s: number): void => { rrPath(g, s * 0.4, s * 0.18, s * 0.2, s * 0.76, 16); fillOl(g, '#3fb950', 6); rrPath(g, s * 0.16, s * 0.42, s * 0.16, s * 0.3, 10); fillOl(g, '#3fb950', 6); rrPath(g, s * 0.68, s * 0.34, s * 0.16, s * 0.3, 10); fillOl(g, '#3fb950', 6); };
const pine = (g: G, s: number): void => { g.fillStyle = INK; g.fillRect(s * 0.46, s * 0.8, s * 0.08, s * 0.16); for (let i = 0; i < 3; i++) { const y = s * (0.12 + i * 0.22); poly(g, [[s / 2, y], [s * (0.78 - i * 0.04), y + s * 0.34], [s * (0.22 + i * 0.04), y + s * 0.34]]); fillOl(g, '#2f9e6a', 5); } };
const palm = (g: G, s: number): void => { g.lineWidth = 12; g.strokeStyle = INK; g.beginPath(); g.moveTo(s * 0.5, s * 0.95); g.quadraticCurveTo(s * 0.58, s * 0.5, s * 0.5, s * 0.3); g.stroke(); g.lineWidth = 6; g.strokeStyle = '#b5833f'; g.stroke(); for (const a of [-2.6, -2.0, -1.2, -0.5]) { g.beginPath(); g.moveTo(s * 0.5, s * 0.3); g.quadraticCurveTo(s * 0.5 + Math.cos(a) * s * 0.3, s * 0.3 + Math.sin(a) * s * 0.3 - 10, s * 0.5 + Math.cos(a) * s * 0.42, s * 0.3 + Math.sin(a) * s * 0.3 + 18); g.lineWidth = 14; g.strokeStyle = INK; g.stroke(); g.lineWidth = 8; g.strokeStyle = '#3fb950'; g.stroke(); } };
const umbrella = (g: G, s: number): void => { g.fillStyle = INK; g.fillRect(s * 0.48, s * 0.32, s * 0.04, s * 0.62); g.beginPath(); g.arc(s / 2, s * 0.36, s * 0.34, Math.PI, 0); g.closePath(); fillOl(g, '#ff6b6b', 6); g.fillStyle = '#fff'; g.fillRect(s * 0.44, s * 0.06, s * 0.12, s * 0.28); };
const moon = (g: G, s: number): void => { circle(g, s / 2, s / 2, s * 0.3); fillOl(g, '#fff6c2', 6); circle(g, s * 0.62, s * 0.42, s * 0.24); g.fillStyle = '#2d2a7a'; g.fill(); };
const stars = (g: G, s: number): void => { for (const [x, y, r] of [[0.3, 0.35, 0.14], [0.65, 0.6, 0.1], [0.55, 0.22, 0.07]] as const) { star(g, s * x, s * y, s * r, s * r * 0.45); fillOl(g, '#fff176', 3); } };
const block = (g: G, s: number): void => { rrPath(g, s * 0.2, s * 0.2, s * 0.6, s * 0.6, 14); fillOl(g, '#4dabf7', 6); circle(g, s / 2, s / 2, s * 0.14); fillOl(g, '#ffffff', 4); };
const ball = (g: G, s: number): void => { circle(g, s / 2, s / 2, s * 0.32); fillOl(g, '#ff6b6b', 6); g.save(); circle(g, s / 2, s / 2, s * 0.32); g.clip(); g.fillStyle = '#fff'; g.fillRect(0, s * 0.44, s, s * 0.12); g.restore(); gloss(g, s * 0.4, s * 0.36, s * 0.09, s * 0.05, 0.6); };
const balloon = (g: G, s: number): void => { g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(s / 2, s * 0.62); g.lineTo(s * 0.46, s * 0.96); g.stroke(); ell(g, s / 2, s * 0.36, s * 0.22, s * 0.28); fillOl(g, '#ffd43b', 6); gloss(g, s * 0.42, s * 0.26, s * 0.06, s * 0.1, 0.6); };
const rock = (g: G, s: number): void => { poly(g, [[s * 0.15, s * 0.8], [s * 0.3, s * 0.4], [s * 0.6, s * 0.3], [s * 0.85, s * 0.8]]); fillOl(g, '#c98a4b', 6); };
const snowman = (g: G, s: number): void => { circle(g, s / 2, s * 0.7, s * 0.22); fillOl(g, '#fff', 6); circle(g, s / 2, s * 0.38, s * 0.15); fillOl(g, '#fff', 6); poly(g, [[s * 0.5, s * 0.38], [s * 0.7, s * 0.42], [s * 0.5, s * 0.45]]); fillOl(g, '#ff922b', 3); };

export const drawProps: Record<ThemeId, readonly DrawFn[]> = {
  toyroom: [prop(block), prop(ball), prop(balloon)],
  desert: [prop(cactus), prop(rock), prop(sun)],
  snowpeak: [prop(pine), prop(snowman), prop(cloud)],
  beach: [prop(palm), prop(umbrella), prop(cloud)],
  night: [prop(cloud), prop(stars), prop(moon)],
};
