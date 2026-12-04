import { describe, expect, it } from 'vitest';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden,
  effectivePlantFor, isGardenComplete, loadGarden, setEnabledCategories,
  type GardenQuestion,
} from './rules';

const qs: GardenQuestion[] = [
  { id: 1, points: 10, region: 'north' }, { id: 2, points: 20, region: 'north' },
  { id: 3, points: 30, region: 'south' }, { id: 4, points: 10, region: 'south' },
];
const fresh = () => createGarden(12345, '2026-12-01', [10, 20, 30], qs);
const answer = (s: ReturnType<typeof fresh>, id: number, correct = true) => applyAnswer(s, qs.find(q => q.id === id)!, correct, qs);

describe('JBQ Garden pure rules', () => {
  it('creates reproducible native plant kinds from the garden seed', () => {
    expect(fresh().plants[1].kind).toEqual(fresh().plants[1].kind);
    expect(fresh().plants[2].kind).not.toEqual(fresh().plants[1].kind);
  });

  it('cultivates, then requires one seedling watering and one young-stage watering on separate days', () => {
    const s = fresh();
    expect(answer(s, 1).plant?.state).toBe('seedling');
    expect(answer(s, 1).action).toBeUndefined(); // one care action per day
    advanceGardenDay(s, '2026-12-02', qs);
    expect(answer(s, 1).plant?.state).toBe('young');
    expect(answer(s, 1).action).toBeUndefined(); // only one care action per day
    advanceGardenDay(s, '2026-12-03', qs);
    expect(answer(s, 1).plant?.state).toBe('mature');
  });

  it('ripens seeds after two separate mature waterings and awards them only on a correct harvest', () => {
    const s = fresh();
    s.plants[1].state = 'mature';
    expect(answer(s, 1).plant?.seedReady).toBeUndefined();
    advanceGardenDay(s, '2026-12-02', qs);
    expect(answer(s, 1).plant?.seedReady).toBe(true);
    expect(s.seeds).toHaveLength(0);
    expect(actionEligibility(s, qs[0]).actions).toEqual(['harvest']);
    expect(applyAnswer(s, qs[0], false, qs, { action: 'harvest' }).quoteIndex).toBe(2);
    expect(s.seeds).toHaveLength(0);
    expect(s.plants[1].seedReady).toBe(true);
    answer(s, 2);
    answer(s, 3);
    answer(s, 4);
    expect(applyAnswer(s, qs[0], true, qs, { action: 'harvest' }).action).toBe('harvest');
    expect(s.seeds).toEqual([{ points: 10, kind: s.plants[1].kind, count: 1 }]);
    expect(s.plants[1].seedReady).toBeUndefined();
    expect(s.progress[1].quoteIndex).toBe(3);
  });

  it('requires attempted answers to three distinct other questions after a wrong answer', () => {
    const s = fresh();
    answer(s, 1, false);
    expect(actionEligibility(s, qs[0]).reason).toBe('cooldown');
    expect(actionEligibility(s, qs[1]).eligible).toBe(true);
    expect(s.progress[1].retryAttempts).toEqual([]);
    answer(s, 2, true);
    advanceGardenDay(s, '2026-12-02', qs);
    answer(s, 2, true);
    answer(s, 3, false);
    expect(s.progress[1].retryAttempts).toEqual([2, 3]);
    expect(actionEligibility(s, qs[0]).eligible).toBe(false);
    answer(s, 4, true);
    expect(actionEligibility(s, qs[0]).eligible).toBe(true);
    expect(s.progress[1].quoteIndex).toBe(0);
    expect(s.progress[3].quoteIndex).toBe(0);
    expect(answer(s, 1).quoteIndex).toBe(1);
  });

  it('allows immediate retry after a wrong watering answer on a wilted plant', () => {
    const s = fresh();
    s.plants[1].state = 'wilting'; s.plants[1].wiltedFrom = 'mature';
    answer(s, 1, false);
    expect(s.progress[1].retryAttempts).toBeUndefined();
    expect(actionEligibility(s, qs[0]).actions).toContain('water');
    expect(applyAnswer(s, qs[0], false, qs, { action: 'water' }).action).toBeUndefined();
    expect(s.progress[1].retryAttempts).toBeUndefined();
    expect(actionEligibility(s, qs[0]).actions).toContain('water');
    s.progress[1].retryAttempts = [2]; // Existing cooldown from another action remains for non-watering actions.
    expect(actionEligibility(s, qs[0]).actions).toEqual(['water']);
    applyAnswer(s, qs[0], false, qs, { action: 'water' });
    expect(s.progress[1].retryAttempts).toEqual([2]);
    expect(applyAnswer(s, qs[0], true, qs, { action: 'water' }).plant?.state).toBe('mature');
  });

  it('restores the prior plant stage and disabled questions are effectively mature', () => {
    const s = fresh();
    s.plants[1].state = 'wilting'; s.plants[1].wiltedFrom = 'young';
    expect(answer(s, 1).plant?.state).toBe('young');
    s.plants[2].state = 'seedling';
    expect(effectivePlantFor(s, qs[1])?.state).toBe('seedling');
    setEnabledCategories(s, [10], qs);
    expect(effectivePlantFor(s, qs[1])?.state).toBe('mature');
    expect(effectivePlantFor(s, qs[2])?.state).toBe('mature'); // disabled wild questions also count as mature
  });

  it('replants only with an explicit action and consumes the selected matching seed', () => {
    const s = fresh();
    const packet = { points: 10 as const, kind: { variety: 'rose', color: 0xff0000 }, count: 1 };
    s.seeds.push(packet); s.plants[1].state = 'mature';
    expect(applyAnswer(s, qs[1], true, qs, { action: 'replant', seed: packet.kind }).action).toBeUndefined();
    const result = applyAnswer(s, qs[0], true, qs, { action: 'replant', seed: packet.kind });
    expect(result.action).toBe('replant');
    expect(result.plant?.state).toBe('seedling');
    expect(result.plant?.kind).toEqual(packet.kind);
    expect(s.seeds).toHaveLength(0);
  });

  it('unlocks only regions whose enabled questions are all healthy; all-disabled is not complete', () => {
    const s = fresh();
    expect(isGardenComplete(s, qs)).toBe(false);
    setEnabledCategories(s, [], qs);
    expect(isGardenComplete(s, qs)).toBe(false);
    setEnabledCategories(s, [10], qs);
    s.plants[1].state = 'mature'; s.plants[4].state = 'mature';
    expect(isGardenComplete(s, qs)).toBe(true);
  });

  it('catches up elapsed calendar days and serializes validated state', () => {
    const s = fresh();
    s.position = '2,-1'; s.decorations['2,-1'] = 'bench'; s.paths.push('2,-1|3,-1');
    const summary = catchUpGarden(s, '2026-12-04', qs);
    expect(summary.advanced).toBe(3);
    const loaded = loadGarden(JSON.parse(JSON.stringify(s)), qs)!;
    expect(loaded.position).toBe('2,-1');
    expect(loaded.decorations).toEqual(s.decorations);
    expect(loadGarden({ day: -1 }, qs)).toBeUndefined();
  });

  it('keeps a day summary deterministic for equal seeds and inputs', () => {
    const a = fresh(), b = fresh();
    for (const id of [1, 2, 3, 4]) { a.plants[id].state = 'mature'; b.plants[id].state = 'mature'; }
    expect(advanceGardenDay(a, '2026-12-02', qs)).toEqual(advanceGardenDay(b, '2026-12-02', qs));
  });

  it('applies an adjustable wilt cap each day and accumulates untended plants', () => {
    const s=fresh();
    for (const q of qs) s.plants[q.id].state='mature';
    s.plants[1].lastCareDay = -3;
    s.plants[2].lastCareDay = -2;
    s.plants[3].lastCareDay = -1;
    const tuning={wiltAfterDays:1,dailyWiltFraction:0.2,minWiltsPerDay:1,maxWiltsPerDay:1};
    const summary=advanceGardenDay(s,'2026-12-04',qs,3,tuning);
    expect(summary.wilted).toEqual([1, 2, 3]);
    expect(Object.values(s.plants).filter(p=>p.state==='wilting')).toHaveLength(3);
    expect(advanceGardenDay(s,'2026-12-05',qs,1,{...tuning,maxWiltsPerDay:0}).wilted).toEqual([]);
  });

  it('wilts twenty percent daily, bounded by five and thirty and available overdue plants', () => {
    const manyQs = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, points: 10 as const, region: 'field' }));
    const s = createGarden(8, '2026-12-01', [10], manyQs);
    for (const q of manyQs) s.plants[q.id].state = 'mature';
    const first = advanceGardenDay(s, '2026-12-02', manyQs, 1, { wiltAfterDays: 1, dailyWiltFraction: 0.2, minWiltsPerDay: 5, maxWiltsPerDay: 30 });
    expect(first.wilted).toHaveLength(10);

    const smallQs = manyQs.slice(0, 10);
    const small = createGarden(8, '2026-12-01', [10], smallQs);
    for (const q of smallQs) small.plants[q.id].state = 'mature';
    expect(advanceGardenDay(small, '2026-12-02', smallQs, 1, { wiltAfterDays: 1, dailyWiltFraction: 0.2, minWiltsPerDay: 5, maxWiltsPerDay: 30 }).wilted).toHaveLength(5);

    const cappedQs = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, points: 10 as const, region: 'field' }));
    const capped = createGarden(8, '2026-12-01', [10], cappedQs);
    for (const q of cappedQs) capped.plants[q.id].state = 'mature';
    expect(advanceGardenDay(capped, '2026-12-02', cappedQs, 1, { wiltAfterDays: 1, dailyWiltFraction: 0.2, minWiltsPerDay: 5, maxWiltsPerDay: 30 }).wilted).toHaveLength(30);

    const unavailableQs = manyQs.slice(0, 12);
    const unavailable = createGarden(8, '2026-12-01', [10], unavailableQs);
    for (const q of unavailableQs) unavailable.plants[q.id].state = 'mature';
    for (const q of unavailableQs.slice(0, 2)) unavailable.plants[q.id].lastCareDay = -1;
    for (const q of unavailableQs.slice(2)) unavailable.plants[q.id].lastCareDay = 1;
    expect(advanceGardenDay(unavailable, '2026-12-02', unavailableQs, 1, { wiltAfterDays: 1, dailyWiltFraction: 0.2, minWiltsPerDay: 5, maxWiltsPerDay: 30 }).wilted).toHaveLength(2);
  });
});
