/** Track generator: a seeded running-total walk over heights; deterministic for (seed, level, tricks). */
import { Rng } from '../../workshop/core/rng';
import { STUNT_GEN, STUNT_LEVELS, type LevelSpec } from '../config';
import { ALL_LEVEL_IDS, type AskKind, type Equation, type FeatureId, type FreestyleOp, type FreestyleSetup, type LevelId, type Op, type Panel, type StyleId, type Track } from '../core/types';
import { splitAimWidth } from './camera';
import { FEATURE_GEOM } from './features';
import { buildGeometry, planLayout } from './geometry';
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

/** A change of 1 or 2 is "small": a track has at most one panel with a small change. */
export function isSmallChange(c: { result: number }, start: number): boolean {
  return Math.abs(c.result - start) <= STUNT_GEN.smallChangeMax;
}

/**
 * can[k][u][h]: a walk of k more panels can start at height h without dead-ending (u = 1: the one small change is
 * already used, so every remaining change must be big). Independent tracks need no chain, only a candidate per panel.
 */
function feasibility(spec: LevelSpec, panels: number, smallRule: boolean): boolean[][][] {
  const row = (fn: (h: number) => boolean): boolean[] => Array.from({ length: spec.maxHeight + 1 }, (_, h) => h >= spec.minHeight && fn(h));
  const can: boolean[][][] = [[new Array(spec.maxHeight + 1).fill(true), new Array(spec.maxHeight + 1).fill(true)]];
  for (let k = 1; k <= panels; k++) {
    const prev = can[k - 1];
    can.push([0, 1].map((u) => row((h) => candidates(h, spec).some((c) => {
      const small = smallRule && isSmallChange(c, h);
      return !(u === 1 && small) && prev[u === 1 || small ? 1 : 0][c.result];
    }))));
  }
  return can;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function pickAsk(spec: LevelSpec, rng: Rng): AskKind {
  const kinds = (Object.keys(spec.asks) as AskKind[]).filter((k) => (spec.asks[k] ?? 0) > 0);
  if (kinds.length === 0) return 'result';
  return rng.weighted(kinds, kinds.map((k) => spec.asks[k] ?? 0));
}

/** Transition style from the height change: every math transition is a jumped gap (cannon for the big climbs). */
export function pickStyle(d: number, rng: Rng): StyleId {
  const g = STUNT_GEN;
  if (d <= g.curveMaxDelta) return 'jump';
  if (d >= g.cannonMinDelta) return rng.weighted<StyleId>(['cannon'], [1]);
  return rng.weighted<StyleId>(['booster', 'bouncer'], [g.upWeights.booster, g.upWeights.bouncer]);
}

/** Keep a seeded panel if it fits. Try compact alternatives using the same landing planner as play. */
function fitPanel(panel: Panel, alternatives: Cand[], featureOrder: FeatureId[], used: ReadonlySet<FeatureId>, spec: LevelSpec): Panel {
  const at = { originX: 0, groundY: 0, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
  const limit = splitAimWidth();
  const { eq } = panel.problem;
  const fits = (candidate: Panel): boolean => {
    const { start, result } = candidate.problem.eq;
    return buildGeometry(candidate, result - start, at, planLayout(candidate, at)).width <= limit;
  };
  if (fits(panel)) return panel;

  // A track never repeats a trick (unless the pool is used up).
  const fresh = featureOrder.filter((feature) => !used.has(feature));
  // Tricks that fit are searched fresh ones first; a repeat is the last resort when nothing unused fits the pane.
  const tricks = [...fresh, ...featureOrder.filter((feature) => used.has(feature))];

  const layouts = alternatives.flatMap(({ op, operand, result }) => {
    const d = result - eq.start;
    const problem = result === eq.result ? panel.problem
      : PROBLEM_KINDS[panel.problem.ask].make({ start: eq.start, op, operand, result }, spec, new Rng(panel.seed));
    const style = result === eq.result ? panel.style : pickStyle(d, new Rng(panel.seed));
    // Compact gap-jump alternatives on a climb (the cannon and the bouncer plan the shortest landings).
    const styles: StyleId[] = d > STUNT_GEN.curveMaxDelta
      ? [style, 'cannon', 'bouncer', 'jump', 'booster']
      : [style];
    return [...new Set(styles)].map((s) => ({ ...panel, problem, style: s }));
  });
  for (const feature of tricks) {
    for (const layout of layouts) {
      for (const mathAt of [panel.mathAt, 1 - panel.mathAt]) {
        const candidate = { ...layout, features: [feature], mathAt };
        if (fits(candidate)) return candidate;
      }
    }
  }
  const shortest = tricks.reduce((a, b) => FEATURE_GEOM[a].length <= FEATURE_GEOM[b].length ? a : b);
  return { ...panel, features: [shortest] };
}

/** `independent`: every panel's start value is free (not the previous result); the entry flat gets a ramp. `freestyle`: range and operators of a Freestyle track. */
export interface GenOptions { tricks?: number; independent?: boolean; freestyle?: FreestyleSetup; op?: FreestyleOp }

/** The level's spec; Freestyle narrows the range top and the operators to the player's setup. */
export function levelSpec(level: LevelId, freestyle?: FreestyleSetup, op?: FreestyleOp): LevelSpec {
  const spec = STUNT_LEVELS[level];
  const pick = (o: FreestyleOp): readonly Op[] => o === 'add' ? ['+'] : o === 'sub' ? ['-'] : ['+', '-'];
  if (level !== 'freestyle') return op && op !== 'both' ? { ...spec, ops: pick(op) } : spec;
  if (!freestyle) return spec;
  const ops = pick(freestyle.op);
  return { ...spec, maxHeight: Math.min(spec.maxHeight, Math.max(spec.minHeight + 1, freestyle.max)), ops };
}

/**
 * Deterministic for (seed, level, tricks, independent). A live-ramp panel with a long fixed jump can leave room for only the shortest
 * tricks, so a walk where no unused trick fits is re-drawn with the next derived stream (the first clean walk wins).
 */
export function generateTrack(seed: number, level: LevelId, opts?: GenOptions): Track {
  let track = buildTrack(seed, level, opts, 0);
  for (let attempt = 1; attempt < 24 && (hasRepeat(track) || hasWidePanel(track)); attempt++) track = buildTrack(seed, level, opts, attempt);
  return track;
}

/** An independent track whose entry ramp leaves a panel wider than the split pane: draw again. */
function hasWidePanel(track: Track): boolean {
  // Freestyle climbs and drops are tall and long on purpose: the camera pans instead.
  if (!track.independent || track.level === 'freestyle') return false;
  const spec = STUNT_LEVELS[track.level];
  const at = { originX: 0, groundY: 0, minHeight: spec.minHeight, maxHeight: spec.maxHeight };
  const limit = splitAimWidth();
  return track.panels.some((p) => buildGeometry(p, p.problem.eq.result - p.problem.eq.start, at, planLayout(p, at)).width > limit);
}

function hasRepeat(track: Track): boolean {
  if (track.tricks !== 1) return false;
  const tricks = track.panels.map((p) => p.features[0]);
  return new Set(tricks).size < tricks.length;
}

function buildTrack(seed: number, level: LevelId, opts: GenOptions | undefined, attempt: number): Track {
  const spec = levelSpec(level, opts?.freestyle, opts?.op);
  const independent = opts?.independent === true;
  const tricks = Math.max(1, Math.min(opts?.tricks ?? spec.tricks, spec.featurePool.length));
  const rng = new Rng(((seed >>> 0) ^ Math.imul(ALL_LEVEL_IDS.indexOf(level) + 1, 0x9e3779b1) ^ Math.imul(tricks, 0x85ebca6b) ^ Math.imul(attempt, 0xc2b2ae35) ^ (independent ? 0x5bd1e995 : 0)) >>> 0);
  // A narrow range or one operator cannot always keep to the small-change rule: then the rule is dropped for the track.
  let smallRule = true;
  let can = feasibility(spec, spec.panels, true);
  if (!can[spec.panels][0].some(Boolean)) { smallRule = false; can = feasibility(spec, spec.panels, false); }
  const isSmall = (c: { result: number }, start: number): boolean => smallRule && isSmallChange(c, start);
  const startsFor = (rem: number, u: 0 | 1): number[] => {
    const out: number[] = [];
    for (let h = spec.minHeight; h <= spec.maxHeight; h++) if (can[rem][u][h]) out.push(h);
    return out;
  };
  const freestyle = level === 'freestyle';
  const singleOp = spec.ops.length === 1;
  // Freestyle, one operator, one running chain: begin at the far end so the 5 panels can use the range instead of draining at once.
  const spread = freestyle && singleOp && !independent;
  let starts = startsFor(spec.panels, 0);
  if (spread) {
    const span = spec.maxHeight - spec.minHeight;
    const far = starts.filter((v) => spec.ops[0] === '-' ? v >= spec.minHeight + span * STUNT_GEN.spreadStartShare : v <= spec.maxHeight - span * STUNT_GEN.spreadStartShare);
    if (far.length > 0) starts = far;
  }
  let h = starts.length > 0 ? rng.pick(starts) : spec.minHeight;
  let smallUsed: 0 | 1 = 0;
  let prevResult: number | null = null;
  const theme = rng.pick(spec.themes);

  const panels: Panel[] = [];
  let prevCand: Cand | null = null;
  const ops: Op[] = [];
  const usedTricks = new Set<FeatureId>();
  let prevFeatures: readonly FeatureId[] = [];

  for (let i = 0; i < spec.panels; i++) {
    // --- equation
    const rem = spec.panels - i - 1;
    if (independent && i > 0) {
      // Independent problems: a free start with at least one allowed candidate (its remaining walk is a single panel at a time).
      // The ramp length is capped so the panel still fits its pane; the pick is otherwise uniform.
      const free = startsFor(1, smallUsed);
      // Freestyle has no ramp cap: starts are uniform over the whole range.
      const near = freestyle ? free : free.filter((v) => { const d = v - (prevResult ?? v); return d <= STUNT_GEN.entryCannonMaxUnits && d >= -STUNT_GEN.entryRampMaxUnits; });
      if (free.length > 0) h = rng.pick(near.length > 0 ? near : free);
    }
    const next = (c: Cand): 0 | 1 => smallUsed === 1 || isSmall(c, h) ? 1 : 0;
    // Independent: each panel only needs its own allowed candidate. Continuous: the rest of the walk must stay feasible.
    const ok = (c: Cand): boolean => !(smallUsed === 1 && isSmall(c, h)) && (independent || can[rem][next(c)][c.result]);
    let pool = candidates(h, spec).filter(ok);
    if (pool.length === 0) pool = candidates(h, spec);
    if (pool.length === 0) break; // impossible level definition
    if (spread) {
      // Each step may use about its fair share of the room left (times a factor), so the remaining panels keep moving.
      const room = spec.ops[0] === '-' ? h - spec.minHeight : spec.maxHeight - h;
      const cap = Math.max(STUNT_GEN.smallChangeMax + 1, Math.ceil(STUNT_GEN.spreadStepFactor * room / (rem + 1)));
      const capped = pool.filter((c) => c.operand <= cap);
      if (capped.length > 0) pool = capped;
    }
    const feasible = pool;
    const last2 = ops.slice(-2);
    if (!independent && last2.length === 2 && last2[0] === last2[1]) {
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
    // Unused tricks first (a track never repeats a trick while the pool lasts), never the same list as the previous panel.
    for (let attempt = 0; attempt < 20; attempt++) {
      const shuffled = rng.shuffle([...spec.featurePool]);
      featureOrder = [...shuffled.filter((f) => !usedTricks.has(f)), ...shuffled.filter((f) => usedTricks.has(f))];
      features = featureOrder.slice(0, tricks);
      if (!sameList(features, prevFeatures)) break;
    }
    const mathAt = tricks >= 2 ? rng.int(1, tricks - 1) : rng.int(0, 1);

    const panel: Panel = {
      index: i, problem, style, features, mathAt, theme, seed: rng.int(1, 0x7fffffff),
      ...(independent && prevResult !== null && prevResult !== h ? { entryFrom: prevResult } : {}),
    };
    const compactFirst = (a: Cand, b: Cand): number => a.operand - b.operand;
    // The fit search is for the standard single-trick layout.
    const fitted = tricks === spec.tricks && level !== 'freestyle' ? fitPanel(panel, [
      c,
      ...pool.filter((p) => p !== c && p.op === op).sort(compactFirst),
      ...pool.filter((p) => p.op !== op).sort(compactFirst),
      ...feasible.filter((p) => !pool.includes(p)).sort(compactFirst),
    ], featureOrder, usedTricks, spec) : panel;
    panels.push(fitted);
    prevCand = fitted.problem.eq;
    prevResult = prevCand.result;
    if (isSmall(prevCand, fitted.problem.eq.start)) smallUsed = 1;
    fitted.features.forEach((f) => usedTricks.add(f));
    prevFeatures = fitted.features;
    ops.push(prevCand.op);
    h = prevCand.result;
  }
  return { seed, level, tricks, minHeight: spec.minHeight, maxHeight: spec.maxHeight, theme, panels, ...(independent ? { independent: true } : {}),
    ...(level !== 'freestyle' && opts?.op && opts.op !== 'both' ? { op: opts.op } : {}),
    ...(level === 'freestyle' && opts?.freestyle ? { freestyle: { ...opts.freestyle } } : {}) };
}
