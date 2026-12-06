import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GARDEN_EDITIONS, gardenEditionQuestions } from './editions';
import { clampSetupCursor, createSetupGarden, generateSetupLayout, rebuildSetupGarden, setupFocusables } from './setupChoices';
import type { PlannerLayout } from './world';

const jbq = GARDEN_EDITIONS.jbq;
const basics27 = GARDEN_EDITIONS['basics-2027'];
const basics28 = GARDEN_EDITIONS['basics-2028'];
let basicsLayout: PlannerLayout;

beforeAll(() => {
  const layout = generateSetupLayout(basics27, () => 'basics-2027-garden-1');
  if (!layout) throw new Error('Expected a generated Basics layout');
  basicsLayout = layout;
});

describe('garden setup choices', () => {
  it('shows point controls only for regular JBQ and clamps focus after edition changes', () => {
    expect(setupFocusables(jbq)).toEqual(['edition:jbq', 'edition:basics-2027', 'edition:basics-2028', 'new-island', 'points:10', 'points:20', 'points:30', 'accept', 'back']);
    expect(setupFocusables(basics27)).toEqual(['edition:jbq', 'edition:basics-2027', 'edition:basics-2028', 'new-island', 'accept', 'back']);
    expect(clampSetupCursor(8, basics27)).toBe(5);
    expect(clampSetupCursor(-4, basics27)).toBe(0);
    expect(clampSetupCursor(6, jbq)).toBe(6);
  });

  it('generates a Basics island from its edition questions and has no Basics fallback', () => {
    expect(basicsLayout.cells.filter(cell => cell.type === 'question')).toHaveLength(144);
    expect(basicsLayout.cells.filter(cell => cell.type === 'plaza')).toHaveLength(8);
    const seed = vi.fn(() => 'unused');
    expect(generateSetupLayout(basics28, seed, () => { throw new Error('generation failed'); })).toBeUndefined();
    expect(seed).toHaveBeenCalledTimes(5);
  });

  it('builds an edition-specific starter garden with enabled point levels', () => {
    const result = createSetupGarden(123, '2027-01-02', [10, 20, 30], basics27, basicsLayout);
    expect(result.state.questionSet).toBe('basics-2027');
    expect(result.state.enabled).toEqual([10]);
    expect(Object.keys(result.state.plants)).toHaveLength(144);
    expect(result.present).toHaveLength(144);
    expect(result.state.position).toBe(`${result.world.origin.q},${result.world.origin.r}`);

    const regularQuestions = gardenEditionQuestions(jbq);
    const regularLayout = generateSetupLayout(jbq, () => 'jbq-setup-rebuild-1');
    if (!regularLayout) throw new Error('Expected a regular JBQ layout');
    const regular = createSetupGarden(321, '2027-01-02', [10, 20, 30], jbq, regularLayout);
    expect(regular.state.questionSet).toBeUndefined();
    expect(regular.state.enabled).toEqual([10, 20, 30]);
    const questionId = gardenEditionQuestions(basics27)[0].id;
    result.state.plants[questionId].state = 'wilting';
    result.state.progress[questionId].quoteIndex = 99;
    result.state.day = 42;
    // A switch to another edition builds fresh state from that edition's own layout.
    const switched = rebuildSetupGarden(result.state, regularLayout, [10, 20], jbq, 456, '2027-01-03');
    expect(switched.state.questionSet).toBeUndefined();
    expect(switched.state.enabled).toEqual([10, 20]);
    expect(switched.state.plants[questionId].state).not.toBe('wilting');
    expect(switched.state.progress[questionId].quoteIndex).toBe(0);
    expect(switched.state.day).toBe(0);
    expect(regularQuestions).toHaveLength(576);
  });
});
