import { describe, expect, it } from 'vitest';
import type { Panel } from '../../core/types';
import { panelGeometry } from '../../logic/geometry';
import { crestsIn, kickerIn } from './spans';

const panel = (features: Panel['features']): Panel => ({
  index: 0, style: 'curve', features, mathAt: 0, theme: 'toyroom', seed: 1,
  problem: { ask: 'result', eq: { start: 3, op: '+', operand: 2, result: 5 }, initial: { kind: 'number', value: 4 }, min: 0, max: 9 },
});
const geom = (f: Panel['features']) => panelGeometry(panel(f), 2, { originX: 0, groundY: 1400, maxHeight: 9 });

describe('stunt art spans', () => {
  it('finds one crest per whoop inside the bumps segment', () => {
    const g = geom(['bumps']);
    const seg = g.segments.find((s) => s.feature === 'bumps')!;
    const c = crestsIn(g, seg);
    expect(c.length).toBeGreaterThanOrEqual(2);
    for (const k of c) { expect(k.x).toBeGreaterThan(seg.x0); expect(k.x).toBeLessThan(seg.x1); expect(k.x1).toBeGreaterThan(k.x0); }
  });
  it('finds the kicker ramp up to its lip', () => {
    const g = geom(['kicker']);
    const seg = g.segments.find((s) => s.feature === 'kicker')!;
    const k = kickerIn(g, seg)!;
    expect(k).toBeDefined();
    expect(k.x1).toBeGreaterThan(k.x0);
    expect(k.lipY).toBeLessThan(k.baseY);
  });
  it('returns nothing on flat segments', () => {
    const g = geom(['loop']);
    const seg = g.segments.find((s) => s.feature === 'loop')!;
    expect(crestsIn(g, seg)).toEqual([]);
    expect(kickerIn(g, seg)).toBeUndefined();
  });
});
