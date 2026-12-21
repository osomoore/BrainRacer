import type { Vec2 } from './types';

/** Town landmarks are offsets from the unchanged depot center, in world pixels. */
export const TOWN_LAYOUT = {
  street: { width: 1500, length: 270, y: 70 },
  corral: { x: -350, y: -380, width: 620, depth: 400 },
  outfitter: { x: -500, y: 390, width: 440, depth: 310 },
  barn: { x: -455, y: -435, width: 170, depth: 125 },
  depotClearance: 165,
} as const;

export type TownPlace = 'corral' | 'outfitter';
export function townPlaceAt(center: Vec2, point: Vec2): TownPlace | null {
  const x = point.x - center.x, y = point.y - center.y;
  const inRect = (r: { x: number; y: number; width: number; depth: number }) =>
    Math.abs(x - r.x) <= r.width / 2 && Math.abs(y - r.y) <= r.depth / 2;
  if (Math.hypot(x, y) <= TOWN_LAYOUT.depotClearance) return null;
  if (inRect(TOWN_LAYOUT.corral)) return 'corral';
  if (inRect(TOWN_LAYOUT.outfitter)) return 'outfitter';
  return null;
}
