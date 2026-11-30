/** Track generator: a seeded random walk over heights; deterministic for (seed, level). */
import { Rng } from '../../workshop/core/rng';
import { STUNT_GEOM, STUNT_LEVELS, type LevelSpec } from '../config';
import { LEVEL_IDS, type AskKind, type Equation, type FeatureId, type LevelId, type Op, type Panel, type StyleId, type Track } from '../core/types';
import { PROBLEM_KINDS } from './problems';
import { FEATURE_GEOM } from './features';
import { endLength, fixedMathLen } from './geometry';
import { STYLE_GEOM } from './styles';

interface Cand { op: Op; operand: number; result: number }

function candidates(h: number, spec: LevelSpec): Cand[] {
  const out: Cand[] = [];
  for (const op of spec.ops) {
    for (let n = spec.operand[0]; n <= spec.operand[1]; n++) {
      const result = op === '+' ? h + n : h - n;
      if (result >= 0 && result <= spec.maxHeight && result !== h) out.push({ op, operand: n, result });
    }
  }
  return out;
}

/** can[k][h]: a walk of k more panels can start at height h without dead-ending. */
function feasibility(spec: LevelSpec, panels: number): boolean[][] {
  const can: boolean[][] = [new Array(spec.maxHeight + 1).fill(true)];
  for (let k = 1; k <= panels; k++) {
    can.push(Array.from({ length: spec.maxHeight + 1 }, (_, h) => candidates(h, spec).some((c) => can[k - 1][c.result])));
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

export function generateTrack(seed: number, level: LevelId): Track {
  const spec = STUNT_LEVELS[level];
  const rng = new Rng(((seed >>> 0) ^ Math.imul(LEVEL_IDS.indexOf(level) + 1, 0x9e3779b1)) >>> 0);
  const can = feasibility(spec, spec.panels);
  const starts: number[] = [];
  for (let h = 0; h <= spec.maxHeight; h++) if (can[spec.panels][h]) starts.push(h);
  let h = starts.length > 0 ? rng.pick(starts) : 0;

  const panels: Panel[] = [];
  let prevAskMissing = false;
  let prevCand: Cand | null = null;
  const ops: Op[] = [];
  let theme = rng.pick(spec.themes);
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
    const opsAvail = [...new Set(pool.map((c) => c.op))];
    const op = rng.pick(opsAvail);
    const c = rng.pick(pool.filter((x) => x.op === op));
    const eq: Equation = { start: h, op: c.op, operand: c.operand, result: c.result };

    // --- ask
    let ask: AskKind = i === 0 || prevAskMissing ? 'result' : pickAsk(spec, rng);
    if (ask === 'operator' && spec.ops.length < 2) ask = 'result';
    const problem = PROBLEM_KINDS[ask].make(eq, spec, rng);

    // --- ramp style (weighted)
    const styleList = Object.entries(spec.styles) as [StyleId, number][];
    let roll = rng.range(0, styleList.reduce((a, [, w]) => a + w, 0));
    let style: StyleId = styleList[0][0];
    for (const [id, w] of styleList) { if (roll < w) { style = id; break; } roll -= w; }

    // --- features: pack as many as fit the panel width budget (so the car and the gate share one screen)
    const proto: Panel = { index: i, problem, style, features: [], theme, seed: 0 };
    const mathLen = fixedMathLen(proto) ?? STYLE_GEOM[style].length(eq.result - eq.start);
    const budget = STUNT_GEOM.panelWidth - 2 * STUNT_GEOM.wallThick - STUNT_GEOM.runIn - endLength(style) - mathLen;
    let features: FeatureId[] = [];
    for (let attempt = 0; attempt < 12; attempt++) {
      features = [];
      let used = 0;
      for (const f of rng.shuffle([...spec.featurePool])) {
        if (features.length >= spec.features[1]) break;
        const len = FEATURE_GEOM[f].length;
        if (used + len <= budget) { features.push(f); used += len; }
      }
      if (features.length === 0 || !sameList(features, prevFeatures)) break;
    }
    // Fill what is left (no long empty stretches): the shortest stunts, repeats allowed, never twice in a row.
    let used = features.reduce((a, f) => a + FEATURE_GEOM[f].length, 0);
    for (let guard = 0; guard < 8 && features.length < spec.features[1]; guard++) {
      const fits = spec.featurePool.filter((f) => used + FEATURE_GEOM[f].length <= budget && f !== features[features.length - 1]);
      if (!fits.length) break;
      const f = rng.pick(fits);
      features.push(f);
      used += FEATURE_GEOM[f].length;
    }
    // Never the exact same panel twice in a row.
    if (features.length > 1 && sameList(features, prevFeatures)) features.pop();

    // --- theme (stable runs)
    if (spec.themes.length > 1 && i > 0 && rng.chance(0.4)) theme = rng.pick(spec.themes.filter((t) => t !== theme));

    panels.push({ index: i, problem, style, features, theme, seed: rng.int(1, 0x7fffffff) });
    prevAskMissing = ask !== 'result';
    prevCand = c;
    prevFeatures = features;
    ops.push(c.op);
    h = c.result;
  }
  return { seed, level, maxHeight: spec.maxHeight, panels };
}
