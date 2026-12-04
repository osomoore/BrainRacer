import type { Theme } from './palette';

export type GroundArtState = 'wild' | 'cleared';
export type GroundArtTheme = Theme | 'yard';
export const GROUND_ART_VARIANTS = [1, 2, 3, 4] as const;
export const GROUND_SOURCE_CROP = { x: 8, y: 16, width: 48, height: 32 } as const;

export function groundArtKey(theme: GroundArtTheme, state: GroundArtState, variant: number) {
  return `garden/ground/${theme}/${state}/v${variant}`;
}

export function groundArtUrl(theme: GroundArtTheme, state: GroundArtState, variant: number) {
  return `/garden/ground/${theme}/${state}/v${variant}.png`;
}

/** Stable per plot, bounded to the four authored ground tiles. */
export function groundVariant(seed: number, id: string) {
  let value = 2166136261;
  const text = `${seed}:${id}`;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0) % GROUND_ART_VARIANTS.length + 1;
}

export interface IllustrationBakeKeyInput {
  theme: GroundArtTheme;
  artState: GroundArtState;
  variant: number;
  useAsset: boolean;
  points: number;
  state: string;
  stage: string;
  variety: string;
  color: number;
  seedReady: boolean;
  /** Bounded per-tile hash (0-27) driving the wilt-crack pattern and procedural plant fallback. */
  detail: number;
  /** The resolved generated-art key composited on top, when one resolves. */
  generatedKey?: string;
}

/**
 * Stable, bounded cache key for a plot's detail-panel composite (new ground plus the generated
 * or procedural plant drawn on top). Everything that changes what gets baked must be represented
 * here or two different plots can share a wrong composite; everything in the input is itself
 * bounded (small enums, a mod-28 hash, or one of a fixed set of asset paths), so the key space
 * stays bounded even though it is keyed per plot content rather than per tile id.
 */
export function illustrationBakeKey(input: IllustrationBakeKeyInput): string {
  const { theme, artState, variant, useAsset, points, state, stage, variety, color, seedReady, detail, generatedKey } = input;
  const gen = generatedKey ? `-${generatedKey}` : '';
  return `garden-ground-illustration-${theme}-${artState}-v${variant}-asset${Number(useAsset)}` +
    `-${points}-${state}-${stage}-${variety}-${color}-seed${Number(seedReady)}-d${detail}${gen}`;
}

/** Integer scanline extents for a 48 by 32 pointy hex, with no antialiased edge pixels. */
export function groundHexRow(y: number) {
  const inset = Math.max(0, Math.ceil((Math.abs(y + 0.5 - 16) - 8) * 3));
  return [Math.min(24, inset), Math.max(24, 48 - inset)] as const;
}

/** Copy the authored 64px ground card onto a hex-sized canvas and clear pixels outside the hex. */
export function drawGroundAsset(
  ctx: CanvasRenderingContext2D, source: CanvasImageSource, leftOffset = 2, topOffset = 2,
) {
  const { x, y, width, height } = GROUND_SOURCE_CROP;
  const canvas = ctx.canvas;
  ctx.save();
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, x, y, width, height, leftOffset, topOffset, width, height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let py = 0; py < canvas.height; py++) {
    const localY = py - topOffset;
    const [left, right] = groundHexRow(localY);
    for (let px = 0; px < canvas.width; px++) {
      if (px < left + leftOffset || px >= right + leftOffset || localY < 0 || localY >= 32) {
        image.data[(py * canvas.width + px) * 4 + 3] = 0;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  ctx.restore();
}
