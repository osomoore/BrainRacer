/**
 * Panel geometry: segments, ground outline, walls. Pure.
 *
 * Panel shape, left to right:
 *   entry gate | entry flat (start height) | tricks before the transition | MATH TRANSITION (start -> result, by style)
 *   | tricks after it (result height) | short flat | gate shoulder | centred gate chasm | next panel's landing hill.
 * Gates are shared: `nextOriginX = exitWallX`. The gate jump starts and ends at the same height, so its shape (and
 * the landing distance after the wall) is the same for every height.
 */
import { STUNT, STUNT_GEN, STUNT_GEOM, STUNT_LEVELS } from '../config';
import type { Answer, AskKind, CarState, FeatureId, Op, Panel, PanelGeometry, Pt, Segment, StuntBits, StyleId } from '../core/types';
import { Rng } from '../../workshop/core/rng';
import { PROBLEM_KINDS } from './problems';
import landingJson from './landingTable.json';
import { simulate } from './run';
import { FEATURE_GEOM } from './features';
import { entryCannon, gateGround, gateLanding, gateShape, STYLE_GEOM, type GateShape } from './styles';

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
  const start = clamp(p.eq.start, 0, maxHeight);
  const lo = Math.min(minHeight, start);
  return [...new Set(answers.map((a) => clamp(p.eq.start + kind.evaluate(p, a).rampDelta, lo, maxHeight) - start))];
}

/** The style that draws a delta: live panels fall back to a steep curve for wild wrong choices (the length is fixed). */
export function styleFor(panel: Panel, delta: number, live: boolean): StyleId {
  const trueD = Math.abs(panel.problem.eq.result - panel.problem.eq.start);
  return live && Math.abs(delta) > Math.max(G.liveDeltaCap, trueD) ? 'curve' : panel.style;
}

/** Math segment length for a panel: live-ramp asks (operator/operand) use the longest length any choice needs, so walls stay put. */
export function fixedMathLen(panel: Panel, maxHeight = 20, minHeight = 1): number | undefined {
  if (panel.problem.ask === 'result') return undefined;
  return liveMathLen(panel, possibleDeltas(panel, maxHeight, minHeight));
}

function liveMathLen(panel: Panel, deltas: readonly number[]): number {
  const { eq } = panel.problem;
  const limit = Math.max(G.liveDeltaCap, Math.abs(eq.result - eq.start));
  let len = mathLength(panel.style, eq.result - eq.start);
  for (const d of deltas) if (Math.abs(d) <= limit) len = Math.max(len, mathLength(panel.style, d));
  return len;
}

const mathLengths = new Map<string, number>();

function mathLength(style: StyleId, delta: number): number {
  const key = `${style}:${delta}`;
  let len = mathLengths.get(key);
  if (len === undefined) {
    len = STYLE_GEOM[style].length(delta);
    mathLengths.set(key, len);
  }
  return len;
}

/** The start-number gate of an independent panel (after the entry ramp, before the first piece): wall body x range and its height. */
export function startGateOf(geom: PanelGeometry): { x0: number; x1: number; h: number } | undefined {
  const e = geom.segments[0];
  if (!geom.handover || !e || e.kind !== 'entry' || e.h0 === e.h1) return undefined;
  const x1 = e.x1 - G.startGateBack;
  return { x0: x1 - G.startGateThick, x1, h: e.h1 };
}

/** Recovery flats in driving order. The last piece uses exitExtra alongside the gate's existing flat. */
export interface PanelLayout { spacers: number[]; exitExtra: number; entryExtra?: number; mathLen?: number }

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

function trackGround() {
  const top: Pt[] = [];
  const gaps: [number, number][] = [];
  const stunts: Required<StuntBits> = { loops: [], pads: [], kicks: [], hoops: [], slows: [], pools: [], boosts: [], flips: [], wires: [] };
  const push = (p: Pt): void => {
    const last = top[top.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) top.push(p);
  };
  return { top, gaps, stunts, push };
}

type TrackGround = ReturnType<typeof trackGround>;

function addMath(track: TrackGround, segment: number, style: StyleId, x: number, h0: number, h1: number,
  unitPx: number, groundY: number, len: number): void {
  const g = STYLE_GEOM[style].ground(x, h0, h1, unitPx, groundY, len);
  g.top.forEach(track.push);
  track.gaps.push(...g.gaps);
  if (g.kick) track.stunts.kicks.push({ ...g.kick, segment });
  if (g.pad) track.stunts.pads.push({ ...g.pad, segment });
  for (const b of g.boosts ?? []) track.stunts.boosts.push({ ...b, segment });
  track.push({ x: x + len, y: groundY - h1 * unitPx });
}

function addFeature(track: TrackGround, segment: number, feature: FeatureId, x: number, y: number, unitPx: number): void {
  const sh = FEATURE_GEOM[feature].shape(x, y, unitPx);
  const { push, gaps, stunts } = track;
  sh.pts.forEach(push);
  gaps.push(...sh.gaps);
  if (sh.loop) stunts.loops.push({ ...sh.loop, y, segment });
  if (sh.pad) stunts.pads.push({ ...sh.pad, y, segment });
  if (sh.kick) stunts.kicks.push({ ...sh.kick, segment });
  for (const k of sh.kicks ?? []) stunts.kicks.push({ ...k, segment });
  if (sh.slow) stunts.slows.push({ ...sh.slow, segment });
  if (sh.pool) stunts.pools.push({ ...sh.pool, segment });
  for (const hp of sh.hoops ?? []) stunts.hoops.push({ ...hp, segment });
  if (sh.flip) stunts.flips.push({ ...sh.flip, segment });
  if (sh.wire) stunts.wires.push({ ...sh.wire, segment });
}

function gateHandover(plane: number, y: number, gs: GateShape): CarState {
  return {
    x: plane, y: y + gs.planeY, vx: gs.planeVx, vy: gs.planeVy,
    angle: Math.atan2(gs.planeVy, gs.planeVx), airborne: true, speed: Math.hypot(gs.planeVx, gs.planeVy),
  };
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
  const track = trackGround();
  const { top, push, gaps, stunts } = track;

  const incoming = panel.index > 0;
  // At a shared gate, the ground starts at touchdown, beyond the airborne hand-over plane.
  let x = incoming ? originX + (gs.landDx - gs.wallDx) : originX + wallThick;
  const entryLen = incoming ? G.gjSettle + (layout.entryExtra ?? 0) : G.runIn;
  // Independent problems: the car lands at the previous result and a short ramp leads to this panel's start height.
  const from = incoming && panel.entryFrom !== undefined ? clamp(panel.entryFrom, 0, maxHeight) : h0;
  // Big rises use a cannon (the math cannon shape); small rises and drops keep the short S-curve ramp.
  const cannonUp = h0 - from >= G.entryCannonFrom;
  const rampLen = from === h0 ? 0 : cannonUp ? entryCannon.length(h0 - from) : Math.max(G.entryRampMin, G.entryRampPerUnit * Math.abs(h0 - from));
  const rampTail = rampLen > 0 ? rampLen + (cannonUp ? G.entryCannonSettle : G.entryRampSettle) : 0;
  segments.push({ kind: 'entry', x0: x, x1: x + entryLen + rampTail, h0: from, h1: h0 });
  if (incoming) {
    gateLanding(x, y(from), gs).forEach(push);
  } else {
    push({ x, y: y(h0) });
  }
  push({ x: x + entryLen, y: y(from) });
  x += entryLen;
  if (rampLen > 0) {
    if (cannonUp) {
      const cg = entryCannon.ground(x, from, h0, unitPx, groundY, rampLen);
      cg.top.forEach(push);
      gaps.push(...cg.gaps);
      if (cg.pad) stunts.pads.push({ ...cg.pad, segment: 0 });
    } else {
      STYLE_GEOM.curve.ground(x, from, h0, unitPx, groundY, rampLen).top.forEach(push);
    }
    push({ x: x + rampLen, y: y(h0) });
    push({ x: x + rampTail, y: y(h0) });
    x += rampTail;
  }

  const live = at.mathLen !== undefined || panel.problem.ask !== 'result';
  let mathLabel = { x, y: y(Math.max(h0, h1)) - 2.2 * unitPx };
  let hc = h0;
  pieceOrder(panel).forEach((piece, order) => {
    const extra = layout.spacers[order] ?? 0;
    const segment = segments.length;
    if (piece === 'math') {
      const sid = styleFor(panel, h1 - h0, live);
      const len = at.mathLen ?? layout.mathLen ?? fixedMathLen(panel, maxHeight, at.minHeight ?? 1) ?? mathLength(sid, h1 - h0);
      segments.push({ kind: 'math', x0: x, x1: x + len + extra, h0, h1 });
      addMath(track, segment, sid, x, h0, h1, unitPx, groundY, len);
      mathLabel = { x: x + len / 2, y: y(Math.max(h0, h1)) - 2.2 * unitPx };
      x += len;
      hc = h1;
    } else {
      const f = panel.features[piece];
      const fg = FEATURE_GEOM[f];
      segments.push({ kind: 'feature', feature: f, x0: x, x1: x + fg.length + extra, h0: hc, h1: hc });
      addFeature(track, segment, f, x, y(hc), unitPx);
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

  const handover = incoming ? gateHandover(originX + wallThick, y(from), gs) : undefined;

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

interface LandingTable {
  features: Map<FeatureId, number>;
  math: Map<string, number>;
  gate?: number;
}

const landingTables = new Map<number, LandingTable>();

/** Table fills since start (or since the last reset): each counts one entry computed by the planner. */
let landingFillCount = 0;
export function landingTableFills(): number { return landingFillCount; }

/** Test hook: forget every table (the precomputed one included) so the lazy path can be compared with it. */
export function resetLandingTables(): void {
  landingTables.clear();
  landingFillCount = 0;
}

function landingTable(unitPx: number): LandingTable {
  let table = landingTables.get(unitPx);
  if (!table) {
    table = { features: new Map(), math: new Map() };
    landingTables.set(unitPx, table);
  }
  return table;
}

/** Use the real contact and bounce rules on a piece with flat ground before and after it. */
function landingProbe(unitPx: number, end: number, delta: number, track: TrackGround, startX: number, handover?: CarState): PanelGeometry {
  const plane = end + G.recoverPx + G.probeRunOut;
  track.push({ x: plane, y: -delta * unitPx });
  return {
    unitPx, originX: startX, groundY: 0, width: plane - startX, maxHeight: Math.max(0, delta),
    entryWallX: startX, exitWallX: plane, wallThick: 0, openingPx: STUNT.openingUnits * unitPx, nextOriginX: plane,
    segments: [{ kind: 'entry', x0: startX, x1: plane, h0: 0, h1: delta }],
    ground: { top: track.top, gaps: track.gaps }, style: 'curve', stunts: track.stunts, handover,
  };
}

function probeLanding(geom: PanelGeometry, delta: number, probeEndX: number, startState?: CarState): number {
  const run = simulate(geom, { pass: true, arrival: delta, opening: delta, rampDelta: delta }, { startState, probeEndX });
  const finalFlight = run.samples.findLastIndex((q) => q.airborne);
  return finalFlight < 0 ? -Infinity : run.samples[finalFlight + 1]?.x ?? geom.exitWallX;
}

function pieceOverhang(unitPx: number, end: number, delta: number, track: TrackGround, maxSpeed: number): number {
  const geom = landingProbe(unitPx, end, delta, track, track.top[0].x);
  const sloped = track.top.some(({ y }, i) => i > 0 && y !== track.top[i - 1].y);
  const speedDependent = sloped && track.stunts.kicks.length === 0 && track.stunts.pads.length === 0;
  const steps = speedDependent ? G.probeSpeedSteps : 0;
  let landedAt = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const speed = speedDependent ? G.minSpeed + (maxSpeed - G.minSpeed) * i / steps : maxSpeed;
    // The previous piece can leave the car anywhere within its next step at the seam.
    for (const phase of [0, 0.33, 0.67]) {
      const x = -phase * speed / G.simHz;
      landedAt = Math.max(landedAt, probeLanding(geom, delta, end, { x, y: 0, speed, vx: 0, vy: 0, angle: 0, airborne: false }));
    }
  }
  return Math.max(0, Math.ceil(landedAt + G.recoverPx + G.probeLandingMargin - end));
}

function featureOverhang(table: LandingTable, feature: FeatureId, unitPx: number): number {
  let extra = table.features.get(feature);
  if (extra === undefined) {
    const track = trackGround();
    track.push({ x: -G.probeFeatureEntrySpeed / G.simHz, y: 0 });
    addFeature(track, 0, feature, 0, 0, unitPx);
    extra = pieceOverhang(unitPx, FEATURE_GEOM[feature].length, 0, track, G.probeFeatureEntrySpeed);
    table.features.set(feature, extra);
    landingFillCount++;
  }
  return extra;
}

function mathOverhang(table: LandingTable, style: StyleId, delta: number, unitPx: number, len: number): number {
  const key = `${style}:${delta}:${len}`;
  let extra = table.math.get(key);
  if (extra === undefined) {
    const track = trackGround();
    // A trick or the entry flat precedes math. The shared gate is the fastest incoming launch.
    track.push({ x: -G.gjVxMax / G.simHz, y: 0 });
    addMath(track, 0, style, 0, 0, delta, unitPx, 0, len);
    extra = pieceOverhang(unitPx, len, delta, track, G.gjVxMax);
    table.math.set(key, extra);
    landingFillCount++;
  }
  return extra;
}

function gateOverhang(table: LandingTable, unitPx: number): number {
  if (table.gate === undefined) {
    const gs = gateShape(unitPx);
    // Start at the shared hand-over plane and probe the actual shoulder. Its length is the minimum entry run;
    // the table supplies any extra flat needed for the landing and recovery.
    const end = gs.landDx + G.gjSettle;
    const track = trackGround();
    gateLanding(gs.landDx, 0, gs).forEach(track.push);
    const geom = landingProbe(unitPx, end, 0, track, gs.landDx, gateHandover(gs.planeDx, 0, gs));
    table.gate = Math.max(0, Math.ceil(probeLanding(geom, 0, end) + G.recoverPx + G.probeLandingMargin - end));
    landingFillCount++;
  }
  return table.gate;
}

/** One math landing-table key the planner asks for: style, ramp delta and transition length. */
interface MathRequest { style: StyleId; delta: number; len: number }

/** Math landing-table keys for a panel: one per possible ramp delta (shared by planLayout and the warm-up). */
function mathRequests(panel: Panel, at: PanelPlacement): MathRequest[] {
  const deltas = possibleDeltas(panel, at.maxHeight, at.minHeight ?? 1);
  const live = at.mathLen !== undefined || panel.problem.ask !== 'result';
  const mathLen = at.mathLen ?? (live ? liveMathLen(panel, deltas) : undefined);
  return deltas.map((delta) => {
    const style = styleFor(panel, delta, live);
    return { style, delta, len: mathLen ?? mathLength(style, delta) };
  });
}

/** Use each piece's landing overhang. Live ramps reserve enough room for every choice in the same layout. */
export function planLayout(panel: Panel, at: PanelPlacement): PanelLayout {
  const unitPx = at.unitPx ?? STUNT.unitPx;
  const table = landingTable(unitPx);
  const live = at.mathLen !== undefined || panel.problem.ask !== 'result';
  const mathLen = at.mathLen ?? (live ? liveMathLen(panel, possibleDeltas(panel, at.maxHeight, at.minHeight ?? 1)) : undefined);
  let mathExtra = 0;
  for (const { style, delta, len } of mathRequests(panel, at)) {
    mathExtra = Math.max(mathExtra, mathOverhang(table, style, delta, unitPx, len));
  }
  const spacers = pieceOrder(panel).map((p) => p === 'math' ? mathExtra : featureOverhang(table, panel.features[p], unitPx));
  // The flat before the gate kicker already supplies part of the last piece's recovery run.
  const last = spacers.length - 1;
  const exitExtra = Math.max(0, spacers[last] - G.gateFlat);
  spacers[last] = 0;
  return { spacers, exitExtra, entryExtra: panel.index > 0 ? gateOverhang(table, unitPx) : 0, mathLen };
}

// ---------------------------------------------------------------- landing-table entries
// The table for STUNT.unitPx ships precomputed in landingTable.json (regenerate: `npm run stunt:table`).
// Anything missing from it is still filled lazily, with the same functions.

export type LandingTask = { kind: 'feature'; feature: FeatureId } | { kind: 'gate' } | { kind: 'math'; style: StyleId; delta: number; len: number };

const LANDING_ASKS = Object.keys(PROBLEM_KINDS) as AskKind[];

/**
 * Every table key the planner can request: features, the gate, then math keys from the same `mathRequests` the planner
 * uses, over every style, start and result height of each level and every ask kind. Each key appears once.
 * A key set that misses a request only costs a lazy fill; the guard test in geometry.test.ts checks the set.
 */
export function landingTasks(unitPx: number): LandingTask[] {
  const tasks: LandingTask[] = [];
  for (const feature of Object.keys(FEATURE_GEOM) as FeatureId[]) tasks.push({ kind: 'feature', feature });
  tasks.push({ kind: 'gate' });
  const seen = new Set<string>();
  const rng = new Rng(0);
  const styles = Object.keys(STYLE_GEOM) as StyleId[];
  // Freestyle (up to 100 units): result questions only, so every key is a delta in one of two styles (a gap jump for
  // every drop and the smallest climbs, the cannon for the big climbs). Keyed by delta, not by start and result.
  const free = STUNT_LEVELS.freestyle;
  const span = free.maxHeight - free.minHeight;
  for (let delta = -span; delta <= span; delta++) {
    if (delta === 0) continue;
    const style: StyleId = delta <= STUNT_GEN.curveMaxDelta ? 'jump' : delta >= STUNT_GEN.cannonMinDelta ? 'cannon' : 'booster';
    const key = `${style}:${delta}:${mathLength(style, delta)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tasks.push({ kind: 'math', style, delta, len: mathLength(style, delta) });
  }
  for (const [id, spec] of Object.entries(STUNT_LEVELS)) {
    if (id === 'freestyle') continue;
    const at: PanelPlacement = { originX: 0, groundY: 0, minHeight: spec.minHeight, maxHeight: spec.maxHeight, unitPx };
    for (const style of styles) {
      for (let start = spec.minHeight; start <= spec.maxHeight; start++) {
        for (let result = spec.minHeight; result <= spec.maxHeight; result++) {
          // Equal start and result (operand 0) is not a generated question, but the planner fixtures use it.
          const op: Op = result >= start ? '+' : '-';
          const eq = { start, op, operand: Math.abs(result - start), result };
          for (const ask of LANDING_ASKS) {
            const problem = PROBLEM_KINDS[ask].make(eq, spec, rng);
            const panel: Panel = { index: 0, problem, style, features: [], mathAt: 0, theme: spec.themes[0], seed: 0 };
            for (const req of mathRequests(panel, at)) {
              const key = `${req.style}:${req.delta}:${req.len}`;
              if (seen.has(key)) continue;
              seen.add(key);
              tasks.push({ kind: 'math', ...req });
            }
          }
        }
      }
    }
  }
  return tasks;
}

/** Stable name of a table entry in landingTable.json. */
export function landingEntryKey(task: LandingTask): string {
  if (task.kind === 'feature') return `feature:${task.feature}`;
  if (task.kind === 'gate') return 'gate';
  return `math:${task.style}:${task.delta}:${task.len}`;
}

function computeTask(table: LandingTable, task: LandingTask, unitPx: number): number {
  if (task.kind === 'feature') return featureOverhang(table, task.feature, unitPx);
  if (task.kind === 'gate') return gateOverhang(table, unitPx);
  return mathOverhang(table, task.style, task.delta, unitPx, task.len);
}

/** One entry computed from scratch (no cache involved). */
export function landingEntry(task: LandingTask, unitPx: number): number {
  return computeTask({ features: new Map(), math: new Map() }, task, unitPx);
}

/** The complete table for `unitPx`, computed from scratch, keyed by `landingEntryKey`. Used by the generator script. */
export function computeLandingEntries(unitPx: number): Record<string, number> {
  const table: LandingTable = { features: new Map(), math: new Map() };
  const out: Record<string, number> = {};
  for (const task of landingTasks(unitPx)) out[landingEntryKey(task)] = computeTask(table, task, unitPx);
  return out;
}

/** Puts precomputed entries into the table for `unitPx`. Keys not given stay lazy. */
export function loadLandingEntries(unitPx: number, entries: Readonly<Record<string, number>>): void {
  const table = landingTable(unitPx);
  for (const [key, value] of Object.entries(entries)) {
    if (key === 'gate') table.gate = value;
    else if (key.startsWith('feature:')) table.features.set(key.slice('feature:'.length) as FeatureId, value);
    else if (key.startsWith('math:')) table.math.set(key.slice('math:'.length), value);
  }
}

if (landingJson.unitPx === STUNT.unitPx) loadLandingEntries(STUNT.unitPx, landingJson.entries);
