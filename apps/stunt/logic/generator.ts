/** Track generator: a seeded running-total walk over heights; deterministic for (seed, level, tricks). */
import { Rng } from '../../workshop/core/rng';
import { STUNT_GEN, STUNT_GEOM, STUNT_LEVELS, type LevelSpec } from '../config';
import { LEVEL_IDS, type AskKind, type Equation, type FeatureId, type LevelId, type Op, type Panel, type StyleId, type Track } from '../core/types';
import { splitAimWidth } from './camera';
import { FEATURE_GEOM } from './features';
import { buildGeometry, fixedMathLen, panelGeometry } from './geometry';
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

// Live ramps can simulate every answer several times. Reuse rejected layouts across seeds and panes.
const wideLayouts = new Set<string>();
const MAX_WIDE_LAYOUTS = 2048;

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

/** Keep a seeded panel if it fits. Try compact alternatives using the same landing planner as play. */
function fitPanel(panel: Panel, alternatives: Cand[], featureOrder: FeatureId[], previous: readonly FeatureId[], spec: LevelSpec): Panel {
  const at = { originX: 0, groundY: 0, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
  const limit = splitAimWidth();
  const { eq } = panel.problem;
  const fits = (candidate: Panel): boolean => {
    const { eq: { start, op, result }, ask } = candidate.problem;
    const d = result - start;
    const mathLen = fixedMathLen(candidate, at.maxHeight, at.minHeight);
    // An operand choice with the same math length and style cutoff has the same ramp options and landing runs.
    const deltas = ask === 'operand' ? `${op}:${Math.max(STUNT_GEOM.liveDeltaCap, Math.abs(d))}` : d;
    const key = `${at.minHeight}:${at.maxHeight}:${candidate.index > 0}:${ask}:${start}:${candidate.problem.max}:${candidate.style}:${deltas}:${mathLen}:${candidate.mathAt}:${candidate.features.join()}`;
    if (wideLayouts.has(key)) return false;
    const placement = { ...at, mathLen };
    if (buildGeometry(candidate, d, placement).width > limit) return false;
    if (panelGeometry(candidate, d, at).width <= limit) return true;
    if (wideLayouts.size === MAX_WIDE_LAYOUTS) wideLayouts.clear();
    wideLayouts.add(key);
    return false;
  };
  if (fits(panel)) return panel;

  const shortest = [...featureOrder].sort((a, b) => FEATURE_GEOM[a].length - FEATURE_GEOM[b].length).slice(0, panel.features.length);
  const compact = featureOrder.filter((f) => shortest.includes(f));
  // Try both routes through the compact set. The order matters when a landing follows the transition.
  const compactOrders = [compact, [...compact].reverse()]
    .flatMap((order) => order.map((_, i) => [...order.slice(i), ...order.slice(0, i)]))
    .filter((order, i, all) => all.findIndex((other) => sameList(order, other)) === i)
    .filter((f) => !sameList(f, previous));
  const otherMathAt = panel.features.length - panel.mathAt;
  const preferredOrder: FeatureId[] = shortest.filter((f) => f !== 'dip').reverse();
  if (shortest.includes('dip')) preferredOrder.push('dip');
  const mathBeforeLast = Math.max(0, panel.features.length - 1);
  const swapped = [...preferredOrder.slice(0, -1).reverse(), ...preferredOrder.slice(-1)];
  const preferredFeatures = [preferredOrder, swapped, ...compactOrders].find((f) => !sameList(f, previous)) ?? preferredOrder;

  const layouts = alternatives.flatMap(({ op, operand, result }) => {
    const d = result - eq.start;
    const problem = result === eq.result ? panel.problem
      : PROBLEM_KINDS[panel.problem.ask].make({ start: eq.start, op, operand, result }, spec, new Rng(panel.seed));
    const style = result === eq.result ? panel.style : pickStyle(d, new Rng(panel.seed));
    // The bouncer's planned landing uses less horizontal room on a big climb.
    const styles: StyleId[] = d > STUNT_GEN.curveMaxDelta
      ? (result === eq.result ? [style, 'bouncer', 'jump', 'booster'] : ['bouncer', style, 'jump', 'booster'])
      : [style];
    return [...new Set(styles)].map((s) => ({ ...panel, problem, style: s }));
  });
  for (const layout of layouts) {
    const candidate = { ...layout, features: preferredFeatures, mathAt: mathBeforeLast };
    if (!fits(candidate)) continue;
    // Keep a seeded trick when there is still room to replace one of the compact pieces.
    const extra = panel.features.find((f) => !preferredFeatures.includes(f));
    if (extra && preferredFeatures.length > 1) {
      const features = [extra, ...preferredFeatures.slice(1)];
      const varied = { ...candidate, features };
      if (!sameList(features, previous) && fits(varied)) return varied;
    }
    return candidate;
  }
  for (const layout of layouts) {
    for (const mathAt of new Set([panel.mathAt, otherMathAt])) {
      for (const features of [panel.features, ...compactOrders]) {
        const candidate = { ...layout, features, mathAt };
        if (fits(candidate)) return candidate;
      }
    }
  }
  return { ...panel, features: preferredFeatures, mathAt: mathBeforeLast };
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
    const feasible = pool;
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
    let featureOrder: FeatureId[] = [];
    for (let attempt = 0; attempt < 20; attempt++) {
      featureOrder = rng.shuffle([...spec.featurePool]);
      features = featureOrder.slice(0, tricks);
      if (!sameList(features, prevFeatures)) break;
    }
    const mathAt = tricks >= 2 ? rng.int(1, tricks - 1) : 0;

    const panel: Panel = { index: i, problem, style, features, mathAt, theme, seed: rng.int(1, 0x7fffffff) };
    const compactFirst = (a: Cand, b: Cand): number => a.operand - b.operand;
    // Saved tracks with the old narrow trick count keep their original seed-to-equation mapping.
    const fitted = tricks === spec.tricks ? fitPanel(panel, [
      c,
      ...pool.filter((p) => p !== c && p.op === op).sort(compactFirst),
      ...pool.filter((p) => p.op !== op).sort(compactFirst),
      ...feasible.filter((p) => !pool.includes(p)).sort(compactFirst),
    ], featureOrder, prevFeatures, spec) : panel;
    panels.push(fitted);
    prevCand = fitted.problem.eq;
    prevFeatures = fitted.features;
    ops.push(prevCand.op);
    h = prevCand.result;
  }
  return { seed, level, tricks, minHeight: spec.minHeight, maxHeight: spec.maxHeight, theme, panels };
}
