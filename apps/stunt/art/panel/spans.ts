/** Pure helpers that read feature shapes back out of `PanelGeometry` (never hard-coded lengths): whoop crests, kicker ramps. */
import type { PanelGeometry, Pt, Segment } from '../../core/types';
import { clipPolyline, monotone } from './geom';

export interface Crest { x: number; y: number; /** x range where the ground is within the top third of the bump. */ x0: number; x1: number }
export interface KickerSpan { /** Where the ramp starts leaving the base line, the lip x and y, the base line y. */ x0: number; x1: number; lipY: number; baseY: number }

const segPts = (geom: PanelGeometry, seg: Segment): Pt[] => monotone(clipPolyline(geom.ground.top, seg.x0, seg.x1));

/** Local crests (highest points) of a bumps segment, with the x range near each peak. */
export function crestsIn(geom: PanelGeometry, seg: Segment): Crest[] {
  const p = segPts(geom, seg);
  if (p.length < 3) return [];
  const base = Math.max(...p.map((q) => q.y));
  const out: Crest[] = [];
  for (let i = 1; i < p.length - 1; i++) {
    if (!(p[i].y < p[i - 1].y - 0.01 && p[i].y <= p[i + 1].y) || base - p[i].y < 4) continue;
    const lim = p[i].y + (base - p[i].y) * 0.3;
    let a = i, b = i;
    while (a > 0 && p[a - 1].y <= lim) a--;
    while (b < p.length - 1 && p[b + 1].y <= lim) b++;
    out.push({ x: p[i].x, y: p[i].y, x0: p[a].x, x1: p[b].x });
  }
  return out;
}

/** The rising ramp of a kicker segment: from where the ground leaves the base line to the lip. */
export function kickerIn(geom: PanelGeometry, seg: Segment): KickerSpan | undefined {
  const p = segPts(geom, seg);
  if (p.length < 3) return undefined;
  const baseY = p[0].y;
  let lip = 0;
  p.forEach((q, i) => { if (q.y < p[lip].y) lip = i; });
  if (baseY - p[lip].y < 4) return undefined;
  let s = lip;
  while (s > 0 && p[s - 1].y < baseY - 0.5) s--;
  return { x0: p[s].x, x1: p[lip].x, lipY: p[lip].y, baseY };
}
