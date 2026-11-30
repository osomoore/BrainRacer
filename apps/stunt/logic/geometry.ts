/** Panel geometry: segments, ground outline, walls. Pure. */
import { STUNT, STUNT_GEOM } from '../config';
import type { PanelGeometry, Panel, Pt, Segment, StuntBits } from '../core/types';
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
  // Live ramps keep one length for every choice: the longest the player could pick (up to 9 either way).
  return Math.max(style.length(eq.result - eq.start), style.length(9));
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
  const gaps: [number, number][] = [];

  let x = originX + STUNT_GEOM.wallThick;
  const flatSeg = (kind: 'entry' | 'exit', len: number, h: number): void => {
    segments.push({ kind, x0: x, x1: x + len, h0: h, h1: h });
    push({ x, y: y(h) });
    push({ x: x + len, y: y(h) });
    x += len;
  };

  const stunts: StuntBits = { loops: [], pads: [], kicks: [], hoops: [], slows: [], pools: [] };
  flatSeg('entry', STUNT_GEOM.runIn, h0);
  for (const f of panel.features) {
    const fg = FEATURE_GEOM[f];
    const segment = segments.length;
    segments.push({ kind: 'feature', feature: f, x0: x, x1: x + fg.length, h0, h1: h0 });
    const sh = fg.shape(x, y(h0), unitPx);
    sh.pts.forEach(push);
    gaps.push(...sh.gaps);
    if (sh.loop) stunts.loops.push({ x: sh.loop.x, y: y(h0), r: sh.loop.r, segment });
    if (sh.pad) stunts.pads.push({ ...sh.pad, y: y(h0), segment });
    if (sh.kick) stunts.kicks.push({ ...sh.kick, segment });
    if (sh.slow) stunts.slows.push({ ...sh.slow, segment });
    if (sh.pool) stunts.pools.push({ ...sh.pool, segment });
    for (const hp of sh.hoops ?? []) stunts.hoops.push({ ...hp, segment });
    x += fg.length;
  }
  const len = at.mathLen ?? fixedMathLen(panel) ?? style.length(h1 - h0);
  segments.push({ kind: 'math', x0: x, x1: x + len, h0, h1 });
  const g = style.ground(x, h0, h1, unitPx, groundY, len);
  g.top.forEach(push);
  gaps.push(...g.gaps);
  if (g.kick) stunts.kicks.push({ ...g.kick, segment: segments.length - 1 });
  x += len;
  push({ x, y: y(h1) });
  // The exit run is the landing platform at the arrival height (every route lands here before the gate).
  flatSeg('exit', STUNT_GEOM.runOut, h1);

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
    stunts,
  };
}
