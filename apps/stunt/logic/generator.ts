/** Track generator: a seeded running-total walk over heights; deterministic for (seed, level, tricks). */
import { Rng } from '../../workshop/core/rng';
import { STUNT_GEN, STUNT_LEVELS, type LevelSpec } from '../config';
import { LEVEL_IDS, type AskKind, type Equation, type FeatureId, type LevelId, type Op, type Panel, type StyleId, type Track } from '../core/types';
import { PROBLEM_KINDS } from './problems';

interface Cand { op: Op; operand: number; result: number }

/** Largest operand that keeps start op n inside the height range. */
export function maxOperandFor(h: number, op: Op, spec: LevelSpec): number {
  return op === '+' ? spec.maxHeight - h : h - spec.minHeight;
}

function bandOk(spec: LevelSpec, start: number, n: number, result: number): boolean {
  if (!spec.band) return true;
  const [lo, hi] = spec.band;
  const inBand = (v: number): boolean => v >= lo && v <= hi;
  const count = (inBand(start) ? 1 : 0) + (inBand(n) ? 1 : 0) + (inBand(result) ? 1 : 0);
  return count >= 2 && (inBand(start) || inBand(result));
}

function candidates(h: number, spec: LevelSpec): Cand[] {
  const out: Cand[] = [];
  // An operand question needs at least one other operand to choose, so keep the range two wide.
  const minRoom = (spec.asks.operand ?? 0) > 0 ? 2 : 1;
  for (const op of spec.ops) {
    const room = maxOperandFor(h, op, spec);
    if (room < minRoom) continue;
    for (let n = 1; n <= room; n++) {
      const result = op === '+' ? h + n : h - n;
      if (bandOk(spec, h, n, result)) out.push({ op, operand: n, result });
    }
  }
  return out;
}

/** can[k][h]: a walk of k more panels can start at height h without dead-ending. */
function feasibility(spec: LevelSpec, panels: number): boolean[][] {
  const can: boolean[][] = [new Array(spec.maxHeight + 1).fill(true)];
  for (let k = 1; k <= panels; k++) {
    can.push(Array.from({ length: spec.maxHeight + 1 }, (_, h) =>
      h >= spec.minHeight && candidates(h, spec).some((c) => can[k - 1][c.result])));
  }
  return can;
}

function pickAsk(spec: LevelSpec, rng: Rng): AskKind {
  const kinds = (Object.keys(spec.asks) as AskKind[]).filter((k) => (spec.asks[k] ?? 0) > 0);
  if (kinds.length === 0) return 'result';
  return rng.weighted(kinds, kinds.map((k) => spec.asks[k] ?? 0));
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Transition style from the height change. */
export function pickStyle(d: number, rng: Rng): StyleId {
  const g = STUNT_GEN;
  if (Math.abs(d) <= g.curveMaxDelta) return 'curve';
  if (d < 0) return 'jump';
  const w = d >= g.favourDelta ? g.upWeightsBig : g.upWeights;
  const ids: StyleId[] = ['jump', 'booster'];
  const ws: number[] = [w.jump, w.booster];
  if (d <= g.bouncerMaxDelta) { ids.push('bouncer'); ws.push(w.bouncer); }
  return rng.weighted(ids, ws);
}

export function generateTrack(seed: number, level: LevelId, opts?: { tricks?: number }): Track {
  const spec = STUNT_LEVELS[level];
  const tricks = Math.max(1, Math.min(opts?.tricks ?? spec.tricks, spec.featurePool.length));
  const rng = new Rng(((seed >>> 0) ^ Math.imul(LEVEL_IDS.indexOf(level) + 1, 0x9e3779b1) ^ Math.imul(tricks, 0x85ebca6b)) >>> 0);
  const can = feasibility(spec, spec.panels);
  const starts: number[] = [];
  for (let h = spec.minHeight; h <= spec.maxHeight; h++) if (can[spec.panels][h]) starts.push(h);
  let h = starts.length > 0 ? rng.pick(starts) : spec.minHeight;
  const theme = rng.pick(spec.themes);

  const panels: Panel[] = [];
  let prevCand: Cand | null = null;
  const ops: Op[] = [];
  let prevFeatures: readonly FeatureId[] = [];

  for (let i = 0; i < spec.panels; i++) {
    // --- equation
    let pool = candidates(h, spec).filter((c) => can[spec.panels - i - 1][c.result]);
    if (pool.length === 0) pool = candidates(h, spec);
    if (pool.length === 0) break; // impossible level definition
    const last2 = ops.slice(-2);
    if (last2.length === 2 && last2[0] === last2[1]) {
      const alt = pool.filter((c) => c.op !== last2[0]);
      if (alt.length > 0) pool = alt;
    }
    if (prevCand) {
      const pc = prevCand;
      const alt = pool.filter((c) => !(c.op === pc.op && c.operand === pc.operand));
      if (alt.length > 0) pool = alt;
    }
    const op = rng.pick([...new Set(pool.map((c) => c.op))]);
    const c = rng.pick(pool.filter((x) => x.op === op));
    const eq: Equation = { start: h, op: c.op, operand: c.operand, result: c.result };

    // --- ask
    let ask = pickAsk(spec, rng);
    if (ask === 'operator' && spec.ops.length < 2) ask = 'result';
    const problem = PROBLEM_KINDS[ask].make(eq, spec, rng);

    // --- transition style
    const style = pickStyle(eq.result - eq.start, rng);

    // --- tricks: distinct inside the panel, never the same list as the previous panel
    let features: FeatureId[] = [];
    for (let attempt = 0; attempt < 20; attempt++) {
      features = rng.shuffle([...spec.featurePool]).slice(0, tricks);
      if (!sameList(features, prevFeatures)) break;
    }
    const mathAt = tricks >= 2 ? rng.int(1, tricks - 1) : 0;

    panels.push({ index: i, problem, style, features, mathAt, theme, seed: rng.int(1, 0x7fffffff) });
    prevCand = c;
    prevFeatures = features;
    ops.push(c.op);
    h = c.result;
  }
  return { seed, level, tricks, minHeight: spec.minHeight, maxHeight: spec.maxHeight, theme, panels };
}
