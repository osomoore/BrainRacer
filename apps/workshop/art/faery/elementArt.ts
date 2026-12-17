/**
 * Element changes no part of the faery's body, so every Element swatch would be the same picture. The element
 * colours her glow, wand tip and wing edges (docs/FAERY.md) and throws its own particles at the station.
 */
import type Phaser from 'phaser';
import { hexToRgb } from '../geom';
import type { FxKind } from '../../run/common/fx';
import { bakeKey, circ, ell, fl, line, ol, type Ctx2D } from '../../run/common/draw';

const hexNum = (hex: string): number => { const [r, g, b] = hexToRgb(hex); return (r << 16) | (g << 8) | b; };

/** A leaf: a symmetric lens, pointed at both ends. Right for foliage, wrong for drops and flames. */
const teardrop = (len: number, wid: number) => (g: Ctx2D): void => {
  g.moveTo(0, -len * 0.5);
  g.quadraticCurveTo(wid, -len * 0.05, 0, len * 0.5);
  g.quadraticCurveTo(-wid, -len * 0.05, 0, -len * 0.5);
  g.closePath();
};

/** A water drop: one point at the top, a round belly at the bottom. */
const droplet = (len: number, wid: number) => (g: Ctx2D): void => {
  g.moveTo(0, -len * 0.5);
  g.bezierCurveTo(wid * 0.44, -len * 0.14, wid, len * 0.1, 0, len * 0.5);
  g.bezierCurveTo(-wid, len * 0.1, -wid * 0.44, -len * 0.14, 0, -len * 0.5);
  g.closePath();
};

/** A flame: tip leaning off to one side with a soft notch on the other, so it never reads as a petal. */
const flameShape = (len: number, wid: number) => (g: Ctx2D): void => {
  g.moveTo(wid * 0.26, -len * 0.5);
  g.bezierCurveTo(wid * 0.95, -len * 0.08, wid * 0.8, len * 0.24, 0, len * 0.5);
  g.bezierCurveTo(-wid * 0.92, len * 0.22, -wid * 0.52, -len * 0.1, -wid * 0.12, -len * 0.24);
  g.quadraticCurveTo(wid * 0.02, -len * 0.4, wid * 0.26, -len * 0.5);
  g.closePath();
};

/** Thick navy line with a thinner bright line on top, same idiom as the buddy pendant's necklace. */
function inkLine(g: Ctx2D, x0: number, y0: number, x1: number, y1: number, lw: number, color: string): void {
  line(g, x0, y0, x1, y1, lw + 2.2, '#1b1b3a');
  line(g, x0, y0, x1, y1, lw, color);
}

/** Small simple snowflake: six spokes from a centre, each with a little forked tip. */
function snowflake(g: Ctx2D, cx: number, cy: number, r: number, lw: number, color: string): void {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a), dy = Math.sin(a);
    inkLine(g, cx, cy, cx + dx * r, cy + dy * r, lw, color);
    const tx = cx + dx * r * 0.62, ty = cy + dy * r * 0.62;
    const px = -dy, py = dx;
    for (const s of [-1, 1]) {
      inkLine(g, tx, ty, tx + (dx * 0.38 + px * s * 0.38) * r, ty + (dy * 0.38 + py * s * 0.38) * r, lw * 0.75, color);
    }
  }
  fl(g, '#fff6dd', circ(cx, cy, r * 0.16));
}

/** Six plain spokes and a centre: what a snowflake can still be at a size where forked tips just blur. */
function plainFlake(g: Ctx2D, cx: number, cy: number, r: number, lw: number, color: string): void {
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    inkLine(g, cx - dx, cy - dy, cx + dx, cy + dy, lw, color);
  }
  fl(g, '#fff6dd', circ(cx, cy, r * 0.2));
}

interface ElementDef {
  /** Tint for the glow / wand tip / wing edges. */
  tint: string;
  /** Pastel badge fill behind the motif cluster. */
  bg: string;
  /** Particle preset thrown at the station, with any override. */
  fx: { kind: FxKind; over?: Record<string, unknown> };
  /** Draws the frozen motif cluster inside a badge of size `s` centred at (cx, cy). */
  draw: (g: Ctx2D, cx: number, cy: number, s: number) => void;
}

const DEFS: Record<string, ElementDef> = {
  'element.wind': {
    tint: '#6fcf7e',
    bg: '#dff6e4',
    fx: { kind: 'leaves' },
    draw: (g, cx, cy, s) => {
      const leaf = (x: number, y: number, ang: number, len: number, wid: number, color: string) => {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        ol(g, color, teardrop(len, wid), Math.max(2.4, s * 0.035));
        g.restore();
      };
      // Swirling leaves caught mid-spin, arranged like a gentle gust.
      leaf(cx - 0.14 * s, cy - 0.10 * s, -0.5, 0.32 * s, 0.11 * s, '#2fb84f');
      leaf(cx + 0.13 * s, cy - 0.03 * s, 2.3, 0.27 * s, 0.10 * s, '#5cc85a');
      leaf(cx + 0.00 * s, cy + 0.19 * s, 4.2, 0.24 * s, 0.09 * s, '#3fa046');
      // Thin curved motion swooshes to read "moving air", not just leaves.
      g.beginPath();
      g.moveTo(cx - 0.36 * s, cy + 0.10 * s);
      g.quadraticCurveTo(cx - 0.16 * s, cy - 0.06 * s, cx - 0.30 * s, cy - 0.22 * s);
      g.strokeStyle = '#1b1b3a';
      g.lineWidth = Math.max(2, s * 0.024);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + 0.20 * s, cy - 0.28 * s);
      g.quadraticCurveTo(cx + 0.34 * s, cy - 0.16 * s, cx + 0.24 * s, cy - 0.04 * s);
      g.stroke();
    },
  },
  'element.fire': {
    tint: '#ff9a3c',
    bg: '#ffe6cc',
    fx: { kind: 'sparkle', over: { tint: [0xff9a3c, 0xffd23f, 0xffc168], speed: { min: 90, max: 230 }, lifespan: 700, quantity: 1 } },
    draw: (g, cx, cy, s) => {
      const flame = (x: number, y: number, ang: number, len: number, wid: number, color: string) => {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        ol(g, color, flameShape(len, wid), Math.max(2.4, s * 0.035));
        g.restore();
      };
      // One friendly campfire-style flame (rounded, never pointy/scary): a warm outer tongue with a
      // brighter core, plus a couple of embers drifting off to the side — reads as fire, not a flower.
      flame(cx, cy + 0.07 * s, 0.08, 0.5 * s, 0.18 * s, '#ff9a3c');
      flame(cx - 0.01 * s, cy + 0.16 * s, 0.1, 0.26 * s, 0.1 * s, '#ffd23f');
      fl(g, '#fff3b0', ell(cx - 0.01 * s, cy + 0.04 * s, 0.05 * s, 0.09 * s, 0.1));
      for (const [dx, dy, r] of [[0.28, -0.08, 0.05], [0.2, -0.3, 0.035]] as const) {
        ol(g, '#ffd23f', circ(cx + dx * s, cy + dy * s, r * s), Math.max(2, s * 0.022));
      }
    },
  },
  'element.ice': {
    tint: '#9fe3f5',
    bg: '#e4f8fd',
    fx: { kind: 'snow', over: { tint: 0xbdeeff } },
    draw: (g, cx, cy, s) => {
      // Three frozen snowflakes at different sizes, scattered so no two overlap.
      snowflake(g, cx - 0.02 * s, cy + 0.01 * s, 0.22 * s, s * 0.03, '#eaf7ff');
      // The forked tips turn to mush under about 25px, so the small pair gets plain spokes.
      plainFlake(g, cx - 0.22 * s, cy - 0.19 * s, 0.10 * s, s * 0.026, '#dff3fb');
      plainFlake(g, cx + 0.23 * s, cy + 0.18 * s, 0.09 * s, s * 0.026, '#dff3fb');
    },
  },
  'element.water': {
    tint: '#2f8fff',
    bg: '#d6ebff',
    fx: { kind: 'bubbles', over: { tint: 0xcdeefc } },
    draw: (g, cx, cy, s) => {
      const drop = (x: number, y: number, ang: number, len: number, wid: number, color: string) => {
        g.save();
        g.translate(x, y);
        g.rotate(ang);
        ol(g, color, droplet(len, wid), Math.max(2.4, s * 0.035));
        g.restore();
      };
      // Plump: a drop much taller than it is wide reads as a leaf or a sliver instead.
      drop(cx, cy - 0.02 * s, 0, 0.44 * s, 0.21 * s, '#2b8cff');
      drop(cx - 0.25 * s, cy + 0.16 * s, -0.12, 0.26 * s, 0.14 * s, '#4fb8ff');
      drop(cx + 0.25 * s, cy + 0.12 * s, 0.14, 0.22 * s, 0.12 * s, '#bfe6ff');
      fl(g, '#eaf7ff', ell(cx - 0.03 * s, cy - 0.12 * s, 0.035 * s, 0.07 * s, -0.2));
      ol(g, 'rgba(255,255,255,0)', circ(cx + 0.30 * s, cy - 0.20 * s, 0.07 * s), Math.max(2, s * 0.02));
    },
  },
  'element.earth': {
    tint: '#b07a43',
    bg: '#ecdfca',
    fx: { kind: 'dust', over: { tint: [0xb07a43, 0x8a5a30, 0xaab2bd] } },
    draw: (g, cx, cy, s) => {
      const pebble = (x: number, y: number, rx: number, ry: number, rot: number, color: string) => {
        ol(g, color, ell(x, y, rx, ry, rot), Math.max(2.4, s * 0.035));
      };
      // A little cluster of pebbles with a scatter of dust flecks above.
      pebble(cx - 0.14 * s, cy + 0.14 * s, 0.17 * s, 0.13 * s, -0.2, '#b07a43');
      pebble(cx + 0.14 * s, cy + 0.16 * s, 0.13 * s, 0.10 * s, 0.3, '#aab2bd');
      pebble(cx + 0.00 * s, cy + 0.26 * s, 0.11 * s, 0.08 * s, 0.05, '#8a5a30');
      for (const [dx, dy, r] of [[-0.22, -0.18, 0.028], [0.02, -0.26, 0.024], [0.22, -0.14, 0.03], [-0.04, -0.08, 0.02]] as const) {
        fl(g, '#d9c6a3', circ(cx + dx * s, cy + dy * s, r * s));
      }
    },
  },
};

/** Tint for the glow, wand tip and wing edges; null leaves the part untinted. */
export function elementTint(variant: string): number | null {
  const def = DEFS[variant];
  return def ? hexNum(def.tint) : null;
}

/** Drawn swatch for an element, or null to fall back to a render of the model. */
export function elementSwatchTexture(scene: Phaser.Scene, variant: string, size: number): string | null {
  const def = DEFS[variant];
  if (!def) return null;
  return bakeKey(scene, `faery:elementSwatch:${variant}:${size}`, size, size, (g) => {
    const cx = size / 2, cy = size / 2, r = size * 0.46;
    ol(g, def.bg, circ(cx, cy, r), Math.max(4, size * 0.07));
    def.draw(g, cx, cy, size);
  });
}

/** The particle preset this element throws, with any tint override for the preset's default colours. */
export function elementFx(variant: string): { kind: FxKind; over?: Record<string, unknown> } | null {
  return DEFS[variant]?.fx ?? null;
}

/**
 * Shown at the wand's tip when no Element is equipped. The Wand station (and its ambient tip sparkle on
 * every other station/board) is reachable long before a player owns any Element — `elementFx('')` returning
 * null made the whole effect a no-op there, so the wand showed nothing at all (playtest). A neutral pale
 * sparkle, not tinted to any particular element, keeps the tip looking "lit" without implying a colour the
 * player hasn't chosen yet.
 */
export const WAND_NEUTRAL_FX: { kind: FxKind; over?: Record<string, unknown> } = {
  kind: 'sparkle',
  over: { tint: [0xffffff, 0xf3e9ff, 0xdcebff], speed: { min: 80, max: 190 }, lifespan: 650, quantity: 1 },
};
