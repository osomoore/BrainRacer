/**
 * Panel geometry: segments, ground outline, walls. Pure.
 *
 * Panel shape, left to right:
 *   entry gate | entry flat (start height) | tricks before the transition | MATH TRANSITION (start -> result, by style)
 *   | tricks after it (result height) | short flat | gate kicker | jump THROUGH the exit gate | next panel's entry flat.
 * Gates are shared: `nextOriginX = exitWallX`. The gate jump starts and ends at the same height, so its shape (and
 * the landing distance after the wall) is the same for every height.
 */
import { STUNT, STUNT_GEOM } from '../config';
import type { Answer, CarState, Panel, PanelGeometry, Pt, Segment, StuntBits, StyleId } from '../core/types';
import { PROBLEM_KINDS } from './problems';
import { simulate } from './run';
import { FEATURE_GEOM } from './features';
import { gateGround, gateLanding, gateShape, STYLE_GEOM } from './styles';

export interface PanelPlacement {
  originX: number; groundY: number; maxHeight: number; unitPx?: number;
  /** Lowest height on the track (default 1). */
  minHeight?: number;
  /** Fixed math segment length (px). Live-ramp panels pass the longest possible length so the exit wall never moves. */
  mathLen?: number;
}

const G = STUNT_GEOM;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Every ramp delta the player can produce on this panel (live ramps) or just the true one, clamped to the track. */
function possibleDeltas(panel: Panel, maxHeight: number, minHeight = 1): number[] {
  const p = panel.problem;
  const kind = PROBLEM_KINDS[p.ask];
  const answers: Answer[] = p.ask === 'operator'
    ? [{ kind: 'operator', op: '+' }, { kind: 'operator', op: '-' }]
    : p.ask === 'operand' ? Array.from({ length: p.max - p.min + 1 }, (_, i) => ({ kind: 'number' as const, value: p.min + i }))
      : [kind.correct(p)];
  const lo = Math.min(minHeight, p.eq.start) - p.eq.start, hi = maxHeight - p.eq.start;
  return [...new Set(answers.map((a) => clamp(kind.evaluate(p, a).rampDelta, lo, hi)))];
}

/** The style that draws a delta: live panels fall back to a steep curve for wild wrong choices (the length is fixed). */
export function styleFor(panel: Panel, delta: number, live: boolean): StyleId {
  const trueD = Math.abs(panel.problem.eq.result - panel.problem.eq.start);
  return live && Math.abs(delta) > Math.max(G.liveDeltaCap, trueD) ? 'curve' : panel.style;
}

/** Math segment length for a panel: live-ramp asks (operator/operand) use the longest length any choice needs, so walls stay put. */
export function fixedMathLen(panel: Panel, maxHeight = 20, minHeight = 1): number | undefined {
  if (panel.problem.ask === 'result') return undefined;
  const { eq } = panel.problem;
  const style = STYLE_GEOM[panel.style];
  const limit = Math.max(G.liveDeltaCap, Math.abs(eq.result - eq.start));
  let len = style.length(eq.result - eq.start);
  for (const d of possibleDeltas(panel, maxHeight, minHeight)) if (Math.abs(d) <= limit) len = Math.max(len, style.length(d));
  return len;
}

/** Extra flat track after each piece (tricks and the transition, in driving order) and before the gate kicker. */
export interface PanelLayout { spacers: number[]; exitExtra: number }

/** Pieces in driving order: tricks before the transition, 'math', the rest. */
function pieceOrder(panel: Panel): ('math' | number)[] {
  const m = clamp(panel.mathAt, 0, panel.features.length);
  const out: ('math' | number)[] = [];
  for (let i = 0; i <= panel.features.length; i++) {
    if (i === m) out.push('math');
    if (i < panel.features.length) out.push(i);
  }
  return out;
}

/**
 * Panel geometry with its landing runs planned (see `planLayout`): the car is back on its wheels before every next
 * piece and before the gate kicker, by real physics.
 */
export function panelGeometry(panel: Panel, rampDelta: number, at: PanelPlacement): PanelGeometry {
  return buildGeometry(panel, rampDelta, at, planLayout(panel, at));
}

/** Geometry for an explicit layout (no planning). */
export function buildGeometry(panel: Panel, rampDelta: number, at: PanelPlacement, layout: PanelLayout = { spacers: [], exitExtra: 0 }): PanelGeometry {
  const unitPx = at.unitPx ?? STUNT.unitPx;
  const { originX, groundY, maxHeight } = at;
  const h0 = clamp(panel.problem.eq.start, 0, maxHeight);
  const h1 = clamp(panel.problem.eq.start + rampDelta, Math.min(at.minHeight ?? 1, h0), maxHeight);
  const y = (h: number): number => groundY - h * unitPx;
  const wallThick = G.wallThick;
  const gs = gateShape(unitPx);

  const segments: Segment[] = [];
  const top: Pt[] = [];
  const push = (p: Pt): void => {
    const l = top[top.length - 1];
    if (!l || l.x !== p.x || l.y !== p.y) top.push(p);
  };
  const gaps: [number, number][] = [];
  const stunts: StuntBits = { loops: [], pads: [], kicks: [], hoops: [], slows: [], pools: [], boosts: [] };

  const incoming = panel.index > 0;
  // At a shared gate, the ground starts at touchdown, beyond the airborne hand-over plane.
  let x = incoming ? originX + (gs.landDx - gs.wallDx) : originX + wallThick;
  const entryLen = incoming ? G.gjRoll : G.runIn;
  segments.push({ kind: 'entry', x0: x, x1: x + entryLen, h0, h1: h0 });
  if (incoming) {
    gateLanding(x, y(h0), gs).forEach(push);
  } else {
    push({ x, y: y(h0) });
  }
  push({ x: x + entryLen, y: y(h0) });
  x += entryLen;

  const live = at.mathLen !== undefined || panel.problem.ask !== 'result';
  let mathLabel = { x, y: y(Math.max(h0, h1)) - 2.2 * unitPx };
  let hc = h0;
  pieceOrder(panel).forEach((piece, order) => {
    const extra = layout.spacers[order] ?? 0;
    const segment = segments.length;
    if (piece === 'math') {
      const sid = styleFor(panel, h1 - h0, live);
      const style = STYLE_GEOM[sid];
      const len = at.mathLen ?? fixedMathLen(panel, maxHeight, at.minHeight ?? 1) ?? style.length(h1 - h0);
      segments.push({ kind: 'math', x0: x, x1: x + len + extra, h0, h1 });
      const g = style.ground(x, h0, h1, unitPx, groundY, len);
      g.top.forEach(push);
      gaps.push(...g.gaps);
      if (g.kick) stunts.kicks.push({ ...g.kick, segment });
      if (g.pad) stunts.pads.push({ ...g.pad, segment });
      for (const b of g.boosts ?? []) stunts.boosts!.push({ ...b, segment });
      push({ x: x + len, y: y(h1) });
      mathLabel = { x: x + len / 2, y: y(Math.max(h0, h1)) - 2.2 * unitPx };
      x += len;
      hc = h1;
    } else {
      const f = panel.features[piece];
      const fg = FEATURE_GEOM[f];
      segments.push({ kind: 'feature', feature: f, x0: x, x1: x + fg.length + extra, h0: hc, h1: hc });
      const sh = fg.shape(x, y(hc), unitPx);
      sh.pts.forEach(push);
      gaps.push(...sh.gaps);
      if (sh.loop) stunts.loops.push({ x: sh.loop.x, y: y(hc), r: sh.loop.r, segment });
      if (sh.pad) stunts.pads.push({ ...sh.pad, y: y(hc), segment });
      if (sh.kick) stunts.kicks.push({ ...sh.kick, segment });
      for (const k of sh.kicks ?? []) stunts.kicks.push({ ...k, segment });
      if (sh.slow) stunts.slows.push({ ...sh.slow, segment });
      if (sh.pool) stunts.pools.push({ ...sh.pool, segment });
      for (const hp of sh.hoops ?? []) stunts.hoops.push({ ...hp, segment });
      x += fg.length;
    }
    // Planned landing run: flat track until the car is back on its wheels.
    if (extra > 0) { push({ x: x + extra, y: y(hc) }); x += extra; }
  });

  // Exit: a short flat at the arrival height, the gate kicker, and the jump through the gate.
  const exitX0 = x;
  const flatLen = G.gateFlat + layout.exitExtra;
  push({ x: x + flatLen, y: y(h1) });
  const kx0 = x + flatLen;
  // The far bank belongs to the next panel (or the finish) and is fixed while a live ramp changes.
  const landingHeight = clamp(panel.problem.eq.result, Math.min(at.minHeight ?? 1, h0), maxHeight);
  const gg = gateGround(kx0, y(h1), unitPx, y(landingHeight));
  gg.pts.forEach(push);
  gaps.push(gg.gap);
  const exitWallX = kx0 + gs.wallDx;
  const plane = gg.plane;
  const exitSeg = segments.length;
  segments.push({ kind: 'exit', x0: exitX0, x1: exitWallX, h0: h1, h1 });
  stunts.kicks.push({ x0: kx0, x1: kx0 + gs.lipDx, speed: gs.speed, vx: gs.vx, vy: gs.vy, segment: exitSeg });

  const handover: CarState | undefined = incoming ? {
    x: originX + wallThick, y: y(h0) + gs.planeY, vx: gs.planeVx, vy: gs.planeVy,
    angle: Math.atan2(gs.planeVy, gs.planeVx), airborne: true, speed: Math.hypot(gs.planeVx, gs.planeVy),
  } : undefined;

  return {
    unitPx, originX, groundY,
    width: plane - originX,
    maxHeight,
    entryWallX: originX,
    exitWallX,
    wallThick,
    openingPx: STUNT.openingUnits * unitPx,
    segments,
    ground: { top, gaps },
    style: panel.style,
    stunts,
    nextOriginX: exitWallX,
    gate: { lipX: kx0 + gs.lipDx, lipY: y(h1) + gs.ky, vx: gs.vx, vy: gs.vy },
    ...(handover ? { handover } : {}),
    mathLabel,
  };
}

/** Length of the track after the last piece (flat + kicker + flight to the wall), px. */
export function endLength(_style?: StyleId): number {
  const gs = gateShape(STUNT.unitPx);
  return G.gateFlat + gs.planeDx;
}

// ---------------------------------------------------------------- layout planning

const planCache = new WeakMap<Panel, Map<string, PanelLayout>>();

/**
 * Lay the track out around the car's flights: simulate with plain physics and, wherever the car is still in the air
 * when the next piece starts or when it nears the gate kicker, add flat track after the piece until it has landed and
 * rolled `STUNT_GEOM.recoverPx`. Live-ramp panels plan for every choice (one layout, walls never move).
 */
export function planLayout(panel: Panel, at: PanelPlacement): PanelLayout {
  const key = `${at.maxHeight}:${at.minHeight ?? 1}:${at.unitPx ?? STUNT.unitPx}:${at.mathLen ?? ''}`;
  let byKey = planCache.get(panel);
  const hit = byKey?.get(key);
  if (hit) return hit;
  const R = G.recoverPx;
  const order = pieceOrder(panel);
  const layout: PanelLayout = { spacers: order.map(() => 0), exitExtra: 0 };
  const deltas = possibleDeltas(panel, at.maxHeight, at.minHeight ?? 1);
  for (let round = 0; round < 14; round++) {
    let changed = false;
    for (const delta of deltas) {
      const geom = buildGeometry(panel, delta, { ...at, originX: 0, groundY: 0 }, layout);
      const run = simulate(geom, { pass: true, arrival: panel.problem.eq.start + delta, opening: panel.problem.eq.start + delta, rampDelta: delta });
      const s = run.samples;
      /** How far past `x` the car must go before it is grounded for R px of travel; 0 when it already is. */
      const shortBy = (x: number): number => {
        let lastAir = -Infinity;
        for (const q of s) { if (q.x > x) break; if (q.airborne) lastAir = q.x; }
        if (lastAir < x - R) return 0;
        let landedAt = Infinity;
        for (const q of s) {
          if (q.x <= lastAir) continue;
          if (q.airborne) { landedAt = Infinity; continue; }
          if (landedAt === Infinity) landedAt = q.x;
          if (q.x - landedAt >= R) break;
        }
        // The probe can end at the gate with no usable landing recorded. Add room and retry.
        return landedAt === Infinity ? R : Math.max(0, landedAt + R - x);
      };
      // After each piece: the next piece (or the gate kicker) starts at segments[k + 2].x0.
      for (let k = 0; k < order.length; k++) {
        const nextX = k + 1 < order.length ? geom.segments[k + 2].x0 : geom.stunts.kicks[geom.stunts.kicks.length - 1].x0;
        const need = shortBy(nextX);
        if (need > 1) {
          if (k + 1 < order.length) layout.spacers[k] += need + 20; else layout.exitExtra += need + 20;
          changed = true; break;
        }
      }
      if (changed) break;
    }
    if (!changed) break;
  }
  if (!byKey) { byKey = new Map(); planCache.set(panel, byKey); }
  byKey.set(key, layout);
  return layout;
}
