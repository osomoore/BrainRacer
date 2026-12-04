/** HSL components use degrees for hue and [0, 1] for saturation and lightness. */
export interface HslColor {
  h: number;
  s: number;
  l: number;
}

/** Convert a CSS #rgb or #rrggbb color to HSL. */
export function hexToHsl(hex: string): HslColor {
  const normalized = hex.startsWith('#') ? hex.slice(1) : hex;
  const expanded = normalized.length === 3
    ? [...normalized].map((digit) => digit + digit).join('')
    : normalized;
  if (!/^[\da-f]{6}$/i.test(expanded)) throw new Error(`Invalid hex color: ${hex}`);

  const r = parseInt(expanded.slice(0, 2), 16) / 255;
  const g = parseInt(expanded.slice(2, 4), 16) / 255;
  const b = parseInt(expanded.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = 60 * (((g - b) / delta) % 6);
  else if (max === g) h = 60 * ((b - r) / delta + 2);
  else h = 60 * ((r - g) / delta + 4);
  if (h < 0) h += 360;
  return { h, s, l };
}

/** Convert HSL to a CSS #rrggbb color. Saturation/lightness are clamped to [0, 1]. */
export function hslToHex({ h, s, l }: HslColor): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = clamp01(s);
  const lightness = clamp01(l);
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = lightness - chroma / 2;
  let rgb: [number, number, number];
  if (hue < 60) rgb = [chroma, x, 0];
  else if (hue < 120) rgb = [x, chroma, 0];
  else if (hue < 180) rgb = [0, chroma, x];
  else if (hue < 240) rgb = [0, x, chroma];
  else if (hue < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];
  return `#${rgb.map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Vibrancy about 1: below it the color washes out toward grey, above it the color is pushed toward
 * its purest form. Saturation alone is not enough - the outline palette is already fully saturated,
 * so scaling S would make everything above 1 a no-op; lightness has to move toward 0.5, where a hue
 * carries its most chroma, for the upper half of the range to do anything at all.
 */
export function applyVibrancy(hex: string, vibrancy: number): string {
  const { h, s, l } = hexToHsl(hex);
  // Scale the lightness pull by saturation: chroma is s * (1 - |2l - 1|), so on a grey there is no
  // chroma to gain and moving l would only darken it. Greys must survive the slider untouched.
  const boost = clamp01(vibrancy - 1) * clamp01(s);
  return hslToHex({ h, s: clamp01(s * vibrancy), l: l + (0.5 - l) * boost });
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
