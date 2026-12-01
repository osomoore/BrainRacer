/** Pure helpers for the math labels and the height lines (no Phaser): counter-scaling and label placement. */
import { STUNT_GEOM } from '../../config';
import type { Op, PanelGeometry, Pt } from '../../core/types';
import { yOnPolyline } from './geom';

/** Scale that keeps a label of `fontPx` at least `minPx` tall on screen at camera `zoom` (never below 1). */
export function labelScale(zoom: number, fontPx: number, minPx = 40, maxScale = 2.6): number {
  const z = Math.max(zoom, 0.01);
  return Math.min(maxScale, Math.max(1, minPx / (fontPx * z)));
}

export type LabelSide = 'above' | 'below';

/** The operator label sits BELOW an addition transition and ABOVE a subtraction one. */
export const rampLabelSide = (op: Op): LabelSide => (op === '+' ? 'below' : 'above');

/** Highest and lowest screen y (smallest / largest y) of a polyline over [x0, x1]. */
export function extentY(pts: readonly Pt[], x0: number, x1: number): { top: number; bottom: number } {
  const ys = [yOnPolyline(pts, x0), yOnPolyline(pts, x1), ...pts.filter((p) => p.x > x0 && p.x < x1).map((p) => p.y)];
  return { top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Highest wheel path over a label's span, including loops and planned launches above the ground outline. */
export function courseTopY(ground: readonly Pt[], stunts: PanelGeometry['stunts'], x0: number, x1: number): number {
  let top = extentY(ground, x0, x1).top;
  for (const { x, y, r } of stunts.loops) {
    const dx = Math.max(x0 - x, 0, x - x1);
    if (dx <= r) top = Math.min(top, y - r - Math.sqrt(r * r - dx * dx));
  }
  const gravity = STUNT_GEOM.gravity;
  const includeAscent = (x: number, y: number, vx: number, vy: number): void => {
    if (x > x1 || vx <= 0 || vy >= 0) return;
    const t0 = Math.max(0, (x0 - x) / vx), t1 = (x1 - x) / vx;
    const t = Math.max(t0, Math.min(t1, -vy / gravity));
    top = Math.min(top, y + vy * t + gravity * t * t / 2);
  };
  for (const k of stunts.kicks) includeAscent(k.x1, yOnPolyline(ground, k.x1), k.vx ?? 0, k.vy ?? 0);
  for (const p of stunts.pads) includeAscent(p.x0, p.y, p.vx ?? STUNT_GEOM.cruise * STUNT_GEOM.padVx, -p.vy);
  return top;
}

/** Keep a ramp plate within the space between the value plates while staying near the transition. */
export function rampPlateCenter(anchor: number, halfW: number, left: number, right: number): number {
  const min = left + halfW, max = right - halfW;
  return min <= max ? Math.max(min, Math.min(anchor, max)) : (left + right) / 2;
}

/**
 * Where the operator plate goes, centred on `cx` with half width `halfW`: `below` = the plate's TOP edge hangs `gap` under
 * the lowest ground in its x range (plus the track strip thickness `strip`); `above` = its BOTTOM edge sits `gap` over the
 * highest ground in its x range, or over `aboveY` (the geometry's label anchor) when that is higher.
 */
export function rampPlateEdgeY(side: LabelSide, ground: readonly Pt[], cx: number, halfW: number, gap: number, strip: number, aboveY?: number): number {
  const e = extentY(ground, cx - halfW, cx + halfW);
  return side === 'below' ? e.bottom + strip + gap : Math.min(e.top - gap, aboveY ?? Infinity);
}

/** Height lines to draw: every integer height from `min` to `max`; every `every`-th one is stronger. */
export function heightLines(min: number, max: number, every: number): { h: number; strong: boolean }[] {
  const out: { h: number; strong: boolean }[] = [];
  for (let h = Math.ceil(min); h <= max; h++) out.push({ h, strong: h % every === 0 });
  return out;
}
