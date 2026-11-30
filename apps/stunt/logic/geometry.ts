/** Panel geometry: segments, ground outline, walls. Pure. */
import { STUNT, STUNT_GEOM } from '../config';
import type { PanelGeometry, Panel, Pt, Segment } from '../core/types';
import { FEATURE_GEOM } from './features';
import { STYLE_GEOM } from './styles';

export interface PanelPlacement {
  originX: number; groundY: number; maxHeight: number; unitPx?: number;
  /** Fixed math segment length (px). Live-ramp panels pass the true answer's length so the exit wall never moves. */
  mathLen?: number;
}

/** Math segment length for a panel: live-ramp asks (operator/operand) use the true delta, so walls stay put. */
export function fixedMathLen(panel: Panel): number | undefined {
  if (panel.problem.ask === 'result') return undefined;
  const { eq } = panel.problem;
  const style = STYLE_GEOM[panel.style];
  // A jump must be flyable for any choice (up to 9 either way), so it always uses the longest span.
  return panel.style === 'jump' ? style.length(9) : style.length(eq.result - eq.start);
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Walls: the entry wall occupies [entryWallX, entryWallX + wallThick]; the exit wall [exitWallX, exitWallX + wallThick]
 * (exitWallX = its left face, where a crashing car stops). Heights are clamped to 0..maxHeight for drawing.
 */
export function panelGeometry(panel: Panel, rampDelta: number, at: PanelPlacement): PanelGeometry {
  const unitPx = at.unitPx ?? STUNT.unitPx;
  const { originX, groundY, maxHeight } = at;
  const style = STYLE_GEOM[panel.style];
  const h0 = clamp(panel.problem.eq.start, 0, maxHeight);
  const h1 = clamp(panel.problem.eq.start + rampDelta, 0, maxHeight);
  const y = (h: number): number => groundY - h * unitPx;

  const segments: Segment[] = [];
  const top: Pt[] = [];
  const push = (p: Pt): void => {
    const l = top[top.length - 1];
    if (!l || l.x !== p.x || l.y !== p.y) top.push(p);
  };
  let gaps: [number, number][] = [];

  let x = originX + STUNT_GEOM.wallThick;
  const flatSeg = (kind: 'entry' | 'exit', len: number, h: number): void => {
    segments.push({ kind, x0: x, x1: x + len, h0: h, h1: h });
    push({ x, y: y(h) });
    push({ x: x + len, y: y(h) });
    x += len;
  };

  flatSeg('entry', STUNT_GEOM.runIn, h0);
  for (const f of panel.features) {
    const len = FEATURE_GEOM[f].length;
    segments.push({ kind: 'feature', feature: f, x0: x, x1: x + len, h0, h1: h0 });
    push({ x, y: y(h0) });
    push({ x: x + len, y: y(h0) });
    x += len;
  }
  const len = at.mathLen ?? fixedMathLen(panel) ?? style.length(h1 - h0);
  segments.push({ kind: 'math', x0: x, x1: x + len, h0, h1 });
  const g = style.ground(x, h0, h1, unitPx, groundY, len);
  g.top.forEach(push);
  gaps = g.gaps;
  x += len;
  push({ x, y: y(h1) });
  flatSeg('exit', panel.style === 'jump' ? 0 : STUNT_GEOM.runOut, h1);

  const exitWallX = x;
  return {
    unitPx, originX, groundY,
    width: exitWallX + STUNT_GEOM.wallThick - originX,
    maxHeight,
    entryWallX: originX,
    exitWallX,
    wallThick: STUNT_GEOM.wallThick,
    openingPx: STUNT.openingUnits * unitPx,
    segments,
    ground: { top, gaps },
    style: panel.style,
  };
}
