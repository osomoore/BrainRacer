/** Panel geometry: segments, ground outline, walls. Pure. */
import { STUNT, STUNT_GEOM } from '../config';
import type { Answer, PanelGeometry, Panel, Pt, Segment, StuntBits, StyleId } from '../core/types';
import { PROBLEM_KINDS } from './problems';
import { carHalfLen, simulate } from './run';
import { FEATURE_GEOM } from './features';
import { solveGateJump, STYLE_GEOM } from './styles';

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
/** Extra flat track planned around the car's flights: after each feature, and on the landing platform. */
export interface PanelLayout { spacers: number[]; exitExtra: number }

/**
 * Panel geometry with its landing runs planned (see `planLayout`): the car is back on its wheels before every next
 * piece and before the gate, by real physics.
 */
export function panelGeometry(panel: Panel, rampDelta: number, at: PanelPlacement): PanelGeometry {
  return buildGeometry(panel, rampDelta, at, planLayout(panel, at));
}

/** Geometry for an explicit layout (no planning). */
export function buildGeometry(panel: Panel, rampDelta: number, at: PanelPlacement, layout: PanelLayout = { spacers: [], exitExtra: 0 }): PanelGeometry {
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
    for (const k of sh.kicks ?? []) stunts.kicks.push({ ...k, segment });
    if (sh.slow) stunts.slows.push({ ...sh.slow, segment });
    if (sh.pool) stunts.pools.push({ ...sh.pool, segment });
    for (const hp of sh.hoops ?? []) stunts.hoops.push({ ...hp, segment });
    // Planned landing run: flat track after the feature until the car is back on its wheels.
    const extra = layout.spacers[segments.length - 2] ?? 0;
    if (extra > 0) { push({ x: x + fg.length + extra, y: y(h0) }); segments[segment].x1 += extra; }
    x += fg.length + extra;
  }
  const len = at.mathLen ?? fixedMathLen(panel) ?? style.length(h1 - h0);
  const wallThick = STUNT_GEOM.wallThick;
  segments.push({ kind: 'math', x0: x, x1: x + len, h0, h1 });
  let exitWallX: number;
  let nextOriginX: number;
  if (panel.style === 'gatejump') {
    // Kicker, then the car flies THROUGH the gate; the ground resumes in a bowl after the gate.
    exitWallX = x + len;
    const hTrue = clamp(panel.problem.eq.result, 0, maxHeight);
    const j = solveGateJump(x, exitWallX, wallThick, h0, h1, unitPx, groundY, hTrue);
    j.kickPts.forEach(push);
    stunts.kicks.push({ ...j.kick, segment: segments.length - 1 });
    gaps.push([j.kx, j.xT]);
    j.bowl.forEach(push);
    nextOriginX = j.xE + STUNT_GEOM.gjRunOn + layout.exitExtra;
    segments.push({ kind: 'exit', x0: exitWallX + wallThick, x1: nextOriginX, h0: h1, h1 });
    push({ x: nextOriginX, y: y(h1) });
  } else {
    const g = style.ground(x, h0, h1, unitPx, groundY, len);
    g.top.forEach(push);
    gaps.push(...g.gaps);
    if (g.kick) stunts.kicks.push({ ...g.kick, segment: segments.length - 1 });
    x += len;
    push({ x, y: y(h1) });
    // The exit run is the landing platform at the arrival height (every route lands here before the gate).
    flatSeg('exit', STUNT_GEOM.runOut + layout.exitExtra, h1);
    exitWallX = x;
    nextOriginX = exitWallX;
  }
  return {
    unitPx, originX, groundY,
    width: Math.max(exitWallX + wallThick, nextOriginX) - originX,
    maxHeight,
    entryWallX: originX,
    exitWallX,
    wallThick,
    openingPx: STUNT.openingUnits * unitPx,
    segments,
    ground: { top, gaps },
    style: panel.style,
    stunts,
    nextOriginX,
  };
}

/** Track length after the math segment: the landing platform before the gate, or the gate + bowl after a gate jump. */
export function endLength(style: StyleId): number {
  return style === 'gatejump' ? STUNT_GEOM.wallThick + STUNT_GEOM.gjAfter + STUNT_GEOM.gjBowlIn + STUNT_GEOM.gjBowl + 200 + STUNT_GEOM.gjRunOn : STUNT_GEOM.runOut;
}

// ---------------------------------------------------------------- layout planning

const planCache = new WeakMap<Panel, Map<string, PanelLayout>>();

/** Every ramp delta the player can produce on this panel (live ramps) or just the true one. */
function possibleDeltas(panel: Panel, maxHeight: number): number[] {
  const p = panel.problem;
  const kind = PROBLEM_KINDS[p.ask];
  const answers: Answer[] = p.ask === 'operator'
    ? [{ kind: 'operator', op: '+' }, { kind: 'operator', op: '-' }]
    : p.ask === 'operand' ? Array.from({ length: p.max - p.min + 1 }, (_, i) => ({ kind: 'number' as const, value: p.min + i }))
      : [kind.correct(p)];
  return [...new Set(answers.map((a) => kind.evaluate(p, a).rampDelta).map((d) => Math.max(-p.eq.start, Math.min(maxHeight - p.eq.start, d))))];
}

/**
 * Lay the track out around the car's flights: simulate with plain physics and, wherever the car is still in the air
 * when the next piece (feature, math ramp) starts or when it nears the gate, add flat track after the launch until it
 * has landed and rolled `STUNT_GEOM.recoverPx`. Live-ramp panels plan for every choice (one layout, walls never move).
 */
export function planLayout(panel: Panel, at: PanelPlacement): PanelLayout {
  const key = `${at.maxHeight}:${at.unitPx ?? STUNT.unitPx}`;
  let byKey = planCache.get(panel);
  const hit = byKey?.get(key);
  if (hit) return hit;
  const R = STUNT_GEOM.recoverPx;
  const layout: PanelLayout = { spacers: panel.features.map(() => 0), exitExtra: 0 };
  const deltas = possibleDeltas(panel, at.maxHeight);
  for (let round = 0; round < 10; round++) {
    let changed = false;
    for (const delta of deltas) {
      const geom = buildGeometry(panel, delta, { ...at, originX: 0, groundY: 0 }, layout);
      const run = simulate(geom, { pass: true, arrival: panel.problem.eq.start + delta, opening: panel.problem.eq.start + delta, rampDelta: delta });
      const s = run.samples;
      /** How far past `x` the car must go before it is grounded for R px of travel; 0 when it already is. */
      const shortBy = (x: number): number => {
        // The car must be on its wheels over [x - R, x]; find when its last flight before x ends.
        let lastAir = -Infinity;
        for (const q of s) { if (q.x > x) break; if (q.airborne) lastAir = q.x; }
        if (lastAir < x - R) return 0;
        // It is still flying (or just landed) near x: measure where it lands for good, then R more.
        let landedAt = Infinity;
        for (const q of s) {
          if (q.x <= lastAir) continue;
          if (q.airborne) { landedAt = Infinity; continue; }
          if (landedAt === Infinity) landedAt = q.x;
          if (q.x - landedAt >= R) break;
        }
        return landedAt === Infinity ? 0 : Math.max(0, landedAt + R - x);
      };
      // After each feature: the next piece (feature or math ramp) starts at segments[j + 1].x0.
      for (let f = 0; f < panel.features.length; f++) {
        const need = shortBy(geom.segments[f + 2].x0);
        if (need > 1 && need + 20 > layout.spacers[f]) { layout.spacers[f] += need + 20; changed = true; break; }
      }
      if (changed) break;
      const need = shortBy(panel.style === 'gatejump' ? geom.nextOriginX + geom.wallThick + carHalfLen(geom) : geom.exitWallX - carHalfLen(geom));
      if (need > 1) { layout.exitExtra += need + 20; changed = true; break; }
    }
    if (!changed) break;
  }
  if (!byKey) { byKey = new Map(); planCache.set(panel, byKey); }
  byKey.set(key, layout);
  return layout;
}
