import { describe, expect, it } from 'vitest';
import type { Panel } from '../../core/types';
import { panelGeometry } from '../../logic/geometry';
import { arcDots, transitionEndX } from './transition';

describe('transition art helpers', () => {
  it('arc dots fly up then stop at the ground', () => {
    const d = arcDots(0, 0, 800, -900, () => 400, 3800);
    expect(d.length).toBeGreaterThan(3);
    expect(d[0].y).toBeLessThan(0);
    expect(d[d.length - 1].y).toBeLessThan(400);
  });
  it('finds where the transition ground reaches the end height', () => {
    for (const style of ['curve', 'jump', 'booster', 'bouncer', 'cannon'] as const) {
      const p: Panel = { index: 0, style, features: [], mathAt: 0, theme: 'toyroom', seed: 1,
        problem: { ask: 'result', eq: { start: 3, op: '+', operand: 4, result: 7 }, initial: { kind: 'number', value: 5 }, min: 0, max: 10 } };
      const g = panelGeometry(p, 4, { originX: 0, groundY: 1400, maxHeight: 10 });
      const m = g.segments.find((s) => s.kind === 'math')!;
      const x = transitionEndX(g)!;
      expect(x).toBeGreaterThan(m.x0);
      expect(x).toBeLessThanOrEqual(m.x1);
    }
  });
});
