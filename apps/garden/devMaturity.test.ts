import { describe, expect, it } from 'vitest';
import { createGarden, type GardenQuestion } from './rules';
import { stepGardenMaturity, stepMaturityState, stepPlantMaturityWithNative } from './devMaturity';

const qs: GardenQuestion[] = [
  { id: 1, points: 10, region: 'north' }, { id: 2, points: 20, region: 'north' },
];
const fresh = () => createGarden(1, '2026-12-01', [10, 20, 30], qs);

describe('JBQ Garden dev-mode maturity stepping', () => {
  it('steps the wild -> seedling -> young -> mature chain one stage at a time', () => {
    expect(stepMaturityState('wild', 'advance')).toBe('seedling');
    expect(stepMaturityState('seedling', 'advance')).toBe('young');
    expect(stepMaturityState('young', 'advance')).toBe('mature');
    expect(stepMaturityState('mature', 'advance')).toBe('mature');
    expect(stepMaturityState('mature', 'decrease')).toBe('young');
    expect(stepMaturityState('young', 'decrease')).toBe('seedling');
    expect(stepMaturityState('seedling', 'decrease')).toBe('wild');
    expect(stepMaturityState('wild', 'decrease')).toBe('wild');
  });

  it('leaves wilting plants untouched in both directions', () => {
    expect(stepMaturityState('wilting', 'advance')).toBe('wilting');
    expect(stepMaturityState('wilting', 'decrease')).toBe('wilting');
  });

  it('advances every plant in the garden one stage and reports how many changed', () => {
    const s = fresh();
    expect(stepGardenMaturity(s, 'advance')).toBe(2);
    expect(s.plants[1].state).toBe('seedling');
    expect(s.plants[2].state).toBe('seedling');
    expect(stepGardenMaturity(s, 'advance')).toBe(2);
    expect(stepGardenMaturity(s, 'advance')).toBe(2);
    expect(s.plants[1].state).toBe('mature');
    expect(stepGardenMaturity(s, 'advance')).toBe(0); // already at the end of the chain
  });

  it('decreases every plant one stage, bottoming out at wild', () => {
    const s = fresh();
    stepGardenMaturity(s, 'advance');
    stepGardenMaturity(s, 'advance');
    expect(s.plants[1].state).toBe('young');
    expect(stepGardenMaturity(s, 'decrease')).toBe(2);
    expect(s.plants[1].state).toBe('seedling');
    expect(stepGardenMaturity(s, 'decrease')).toBe(2);
    expect(s.plants[1].state).toBe('wild');
    expect(stepGardenMaturity(s, 'decrease')).toBe(0); // already wild
  });

  it('uses the supplied native kind when cultivating wild plants, including after retreat', () => {
    const s = fresh();
    const native = { variety: 'tulip', color: 0xffaabb };
    stepGardenMaturity(s, 'advance', () => native);
    expect(s.plants[1].kind).toEqual(native);
    expect(s.plants[1].kind).not.toBe(native);
    s.plants[1].kind = { variety: 'oak', color: 1 };
    stepGardenMaturity(s, 'decrease', () => native);
    stepGardenMaturity(s, 'advance', () => native);
    expect(s.plants[1].kind).toEqual(native);
    s.plants[1].kind = { variety: 'oak', color: 1 };
    stepGardenMaturity(s, 'advance', () => native);
    expect(s.plants[1].kind.variety).toBe('oak');
  });

  it('shares native assignment for an individual first growth step', () => {
    const s = fresh();
    const native = { variety: 'tulip', color: 0xffaabb };
    expect(stepPlantMaturityWithNative(s.plants[1], 'advance', native)).toBe(true);
    expect(s.plants[1].state).toBe('seedling');
    expect(s.plants[1].kind).toEqual(native);
    expect(s.plants[1].kind).not.toBe(native);

    s.plants[1].kind = { variety: 'oak', color: 1 };
    expect(stepPlantMaturityWithNative(s.plants[1], 'advance', native)).toBe(true);
    expect(s.plants[1].kind.variety).toBe('oak');
  });

  it('a wilting plant is skipped while its healthy siblings still step', () => {
    const s = fresh();
    s.plants[1].state = 'young';
    s.plants[2].state = 'wilting';
    s.plants[2].wiltedFrom = 'young';
    expect(stepGardenMaturity(s, 'advance')).toBe(1);
    expect(s.plants[1].state).toBe('mature');
    expect(s.plants[2].state).toBe('wilting');
    expect(s.plants[2].wiltedFrom).toBe('young');
  });

  it('clears stage-specific fields that no longer apply after a step', () => {
    const s = fresh();
    s.plants[1].state = 'mature';
    s.plants[1].seedReady = true;
    s.plants[1].matureCareCount = 2;
    stepGardenMaturity(s, 'decrease');
    expect(s.plants[1].state).toBe('young');
    expect(s.plants[1].seedReady).toBeUndefined();
    expect(s.plants[1].matureCareCount).toBe(0);

    s.plants[2].state = 'young';
    s.plants[2].youngCareCount = 1;
    stepGardenMaturity(s, 'advance');
    expect(s.plants[2].state).toBe('mature');
    expect(s.plants[2].youngCareCount).toBe(0);
  });
});
