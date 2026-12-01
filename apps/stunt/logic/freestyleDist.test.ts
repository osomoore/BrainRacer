import { describe, expect, it } from 'vitest';
import { generateTrack } from './generator';

const SEEDS = 300;

/** Mean start, mean operand, share of start/result values in the top half of the range, plus generation timing. */
function stats(max: number, op: 'add' | 'sub' | 'both', independent: boolean) {
  let n = 0, starts = 0, operands = 0, top = 0, vals = 0;
  const times: number[] = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const t0 = performance.now();
    const t = generateTrack(seed, 'freestyle', { freestyle: { max, op }, independent });
    times.push(performance.now() - t0);
    for (const { problem } of t.panels) {
      const { start, operand, result } = problem.eq;
      n++; starts += start; operands += operand;
      for (const v of [start, result]) { vals++; if (v > max / 2) top++; }
    }
  }
  times.sort((a, b) => a - b);
  return { meanStart: starts / n, meanOperand: operands / n, topShare: top / vals, median: times[times.length >> 1], worst: times[times.length - 1] };
}

describe('Freestyle distribution', () => {
  for (const max of [20, 50, 100]) for (const op of ['add', 'sub', 'both'] as const) for (const ind of [false, true]) {
    it(`max ${max} ${op}${ind ? ' independent' : ''}: starts and operands are spread over the range`, () => {
      const s = stats(max, op, ind);
      expect(s.meanStart).toBeGreaterThan(max * 0.3);
      expect(s.meanStart).toBeLessThan(max * 0.7);
      // Operands use the room: not stuck at 1-5 (a wide range allows big steps).
      if (max >= 50) expect(s.meanOperand).toBeGreaterThan(max * (ind || op === 'both' ? 0.1 : 0.06));
      // A good share of the values sits in the top half of the range, and a good share outside it.
      expect(s.topShare).toBeGreaterThan(0.3);
      expect(s.topShare).toBeLessThan(0.7);
      expect(s.worst).toBeLessThan(500);
    });
  }
});
