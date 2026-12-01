/** Hand-built panels for tests (the generator is not needed): every style, every trick, up/down/flat transitions. */
import type { FeatureId, Panel, StyleId } from '../core/types';

export function mkPanel(index: number, start: number, result: number, style: StyleId, features: FeatureId[], mathAt = 1, ask: 'result' | 'operand' = 'result'): Panel {
  const op = result >= start ? '+' : '-';
  const operand = Math.abs(result - start);
  return {
    index, style, features, mathAt, theme: 'toyroom', seed: 1,
    problem: { ask, eq: { start, op, operand, result }, initial: { kind: 'number', value: ask === 'result' ? start : Math.max(1, operand + 1) }, min: 1, max: 20 },
  };
}

export const ALL: FeatureId[] = ['loop', 'snow', 'water', 'hoops', 'mud', 'hill', 'dip', 'gap', 'bounce', 'bumps', 'kicker', 'flip', 'wire'];
export const STYLES: StyleId[] = ['curve', 'jump', 'booster', 'bouncer', 'cannon'];
const CASES: [number, number][] = [[5, 5], [5, 7], [4, 13], [12, 4], [17, 18], [2, 19], [20, 11]];

/** Panels covering every style, every trick, both transition positions, up/down/flat. */
export function* panelCases(): Generator<Panel> {
  let n = 0;
  for (const style of STYLES) for (const [s, r] of CASES) {
    for (const mathAt of [0, 1, 2]) {
      const f = [ALL[n % ALL.length], ALL[(n + 3) % ALL.length], ALL[(n + 7) % ALL.length]];
      yield mkPanel(n % 2, s, r, style, f, mathAt);
      n++;
    }
  }
  for (const f of ALL) yield mkPanel(1, 8, 8, 'curve', [f, f], 1);
}

