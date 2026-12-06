import { describe, expect, it } from 'vitest';
import { GARDEN } from '../../src/config/gardenConfig';
import {
  actionEligibility, advanceGardenDay, applyAnswer, catchUpGarden, createGarden,
  effectivePlantFor, isGardenComplete, loadGarden, regionGrowthStage, setAllowance, setEnabledCategories,
  type GardenQuestion,
} from './rules';

const qs: GardenQuestion[] = [
  { id: 1, points: 10, region: 'north' }, { id: 2, points: 20, region: 'north' },
  { id: 3, points: 30, region: 'south' }, { id: 4, points: 10, region: 'south' },
];
const fresh = () => createGarden(12345, '2026-12-01', [10, 20, 30], qs);
const answer = (s: ReturnType<typeof fresh>, id: number, correct = true) => applyAnswer(s, qs.find(q => q.id === id)!, correct, qs);

const noWilting = { ...GARDEN, maxWiltsPerDay: 0 };

describe('JBQ Garden pure rules', () => {
  it('pins Basics gardens to ten points and preserves a valid question set on load', () => {
    const basics = createGarden(99, '2026-12-01', [20, 30], qs, 'basics-2027');
    expect(basics.questionSet).toBe('basics-2027');
    expect(basics.enabled).toEqual([10]);

    const loaded = loadGarden({ ...basics, enabled: [20] }, qs)!;
    expect(loaded.questionSet).toBe('basics-2027');
    expect(loaded.enabled).toEqual([10]);
  });

  it('does not change Basics levels through allowance or category setters', () => {
    const s = createGarden(99, '2026-12-01', [10], qs, 'basics-2028');
    const before = JSON.parse(JSON.stringify(s));
    setAllowance(s, [20, 30], qs);
    setEnabledCategories(s, [20], qs);
    expect(s).toEqual(before);
  });

  it('creates reproducible native plant kinds from the garden seed', () => {
    expect(fresh().plants[1].kind).toEqual(fresh().plants[1].kind);
    expect(fresh().plants[2].kind).not.toEqual(fresh().plants[1].kind);
  });

  it('cultivates, then requires one seedling watering and one young-stage watering on separate days', () => {
    const s = fresh();
    expect(answer(s, 1).plant?.state).toBe('seedling');
    expect(answer(s, 1).action).toBeUndefined(); // one care action per day
    advanceGardenDay(s, '2026-12-02', qs, 1, noWilting);
    expect(answer(s, 1).plant?.state).toBe('young');
    expect(answer(s, 1).action).toBeUndefined(); // only one care action per day
    advanceGardenDay(s, '2026-12-03', qs, 1, noWilting);
    expect(answer(s, 1).plant?.state).toBe('mature');
  });

  it('automatically adds a seed on the third distinct day of healthy mature watering', () => {
    const s = fresh();
    s.plants[1].state = 'mature';
    expect(answer(s, 1).plant?.matureCareCount).toBe(1);
    expect(answer(s, 1).action).toBeUndefined();
    advanceGardenDay(s, '2026-12-02', qs, 1, noWilting);
    expect(answer(s, 1).plant?.matureCareCount).toBe(2);
    expect(s.seeds).toHaveLength(0);
    advanceGardenDay(s, '2026-12-03', qs, 1, noWilting);
    expect(answer(s, 1)).toMatchObject({ action: 'water', seedCollected: true, plant: { matureCareCount: 0 } });
    expect(answer(s, 1).action).toBeUndefined();
    expect(s.seeds).toEqual([{ points: 10, kind: s.plants[1].kind, count: 1 }]);
    expect(s.progress[1].quoteIndex).toBe(3);
  });

  it('keeps legacy seed progress through a wilt and awards the seed after the next healthy watering', () => {
    const s = fresh();
    s.plants[1].state = 'wilting';
    s.plants[1].wiltedFrom = 'mature';
    s.plants[1].seedReady = true;
    expect(answer(s, 1, false).action).toBeUndefined();
    expect(answer(s, 1)).toMatchObject({ action: 'water', plant: { state: 'mature', seedReady: true } });
    expect(s.seeds).toHaveLength(0);

    advanceGardenDay(s, '2026-12-02', qs, 1, noWilting);
    expect(answer(s, 1).seedCollected).toBe(true);
    expect(s.plants[1].seedReady).toBeUndefined();
    expect(s.seeds).toHaveLength(1);
  });

  it('replants after watering on the same day and retains the daily watering limit', () => {
    const s = fresh();
    s.plants[1].state = 'young';
    expect(answer(s, 1).plant?.state).toBe('mature');
    expect(actionEligibility(s, qs[0]).actions).toEqual(['replant']);
    expect(applyAnswer(s, qs[0], true, qs, { action: 'replant' }).plant?.state).toBe('seedling');
    expect(s.plants[1].plantedDay).toBe(s.day);
    expect(applyAnswer(s, qs[0], true, qs, { action: 'water' }).action).toBeUndefined();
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

  it('restores the prior plant stage and disabled questions read as their region average', () => {
    const s = fresh();
    s.plants[1].state = 'wilting'; s.plants[1].wiltedFrom = 'young';
    expect(answer(s, 1).plant?.state).toBe('young'); // q1 (north, 10pts) is now 'young'
    s.plants[2].state = 'seedling';
    expect(effectivePlantFor(s, qs[1], qs)?.state).toBe('seedling');
    setEnabledCategories(s, [10], qs);
    // q2 (north, 20pts) is disabled: north's only enabled (10pt) plant is q1, which is 'young'.
    expect(effectivePlantFor(s, qs[1], qs)?.state).toBe('young');
    // q3 (south, 30pts) is disabled: south's only enabled (10pt) plant is q4, still untouched 'wild'.
    expect(effectivePlantFor(s, qs[2], qs)?.state).toBe('wild');
  });

  describe('regionGrowthStage averages growth across a region\'s enabled, planted questions', () => {
    it('floors a mixed-stage average downward', () => {
      const s = fresh();
      s.plants[1].state = 'young'; // north, 10pts -> 2
      s.plants[2].state = 'seedling'; // north, 20pts -> 1
      expect(regionGrowthStage(s, 'north', qs)).toBe('seedling'); // (2+1)/2 = 1.5 -> floor 1
    });

    it('is mature only when every enabled planted question in the region is mature', () => {
      const s = fresh();
      s.plants[1].state = 'mature';
      s.plants[2].state = 'mature';
      expect(regionGrowthStage(s, 'north', qs)).toBe('mature');
    });

    it('caps a wilting-from-mature plant below mature, so it never reads as fully grown', () => {
      const s = fresh();
      s.plants[1].state = 'mature';
      s.plants[2].state = 'wilting'; s.plants[2].wiltedFrom = 'mature';
      expect(regionGrowthStage(s, 'north', qs)).toBe('young'); // (3+2)/2 = 2.5 -> floor 2, not mature
    });

    it('is wild when the region has no enabled planted questions', () => {
      const s = fresh();
      setEnabledCategories(s, [20], qs); // south has no 20-point question
      expect(regionGrowthStage(s, 'south', qs)).toBe('wild');
    });
  });

  describe('setAllowance changes which levels are played without disturbing untouched levels', () => {
    it('resets a switched-off level to a fresh wild plant and progress', () => {
      const s = fresh();
      answer(s, 1);
      expect(s.plants[1].state).toBe('seedling');
      setAllowance(s, [20, 30], qs); // turn 10 off
      expect(s.plants[1].state).toBe('wild');
      expect(s.plants[1].matureCareCount).toBe(0);
      expect(s.plants[1].youngCareCount).toBe(0);
      expect(s.plants[1].wiltedFrom).toBeUndefined();
      expect(s.plants[1].seedReady).toBeUndefined();
      expect(s.progress[1]).toEqual({ quoteIndex: 0 });
      expect(s.enabled).toEqual([20, 30]);
    });

    it('starts a switched-on level as a seedling', () => {
      const s = fresh();
      setAllowance(s, [20, 30], qs); // 10 off
      setAllowance(s, [10, 20, 30], qs); // 10 back on
      expect(s.plants[1].state).toBe('seedling');
      expect(s.progress[1]).toEqual({ quoteIndex: 0 });
    });

    it('keeps a level\'s plant stage, counters and quoteIndex untouched when it stays enabled', () => {
      const s = fresh();
      s.plants[2].state = 'young'; s.plants[2].youngCareCount = 1;
      s.progress[2].quoteIndex = 5;
      setAllowance(s, [10, 20], qs); // drop 30, keep 10 and 20
      expect(s.plants[2].state).toBe('young');
      expect(s.plants[2].youngCareCount).toBe(1);
      expect(s.progress[2].quoteIndex).toBe(5);
    });

    it('is a no-op when the requested set is empty', () => {
      const s = fresh();
      const before = JSON.parse(JSON.stringify(s));
      setAllowance(s, [], qs);
      expect(JSON.parse(JSON.stringify(s))).toEqual(before);
    });
  });

  it('uses the selected seed on a different point level and consumes it once', () => {
    const s = fresh();
    const packet = { points: 10 as const, kind: { variety: 'rose', color: 0xff0000 }, count: 1 };
    s.seeds.push(packet); s.plants[1].state = 'mature';
    const result = applyAnswer(s, qs[1], true, qs, { action: 'replant', seed: packet.kind });
    expect(result.action).toBe('replant');
    expect(result.plant?.state).toBe('seedling');
    expect(result.plant?.kind).toEqual(packet.kind);
    expect(s.seeds).toHaveLength(0);
    expect(applyAnswer(s, qs[0], true, qs, { action: 'replant', seed: packet.kind }).action).toBeUndefined();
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

  it('keeps wilting deterministic regardless of care history', () => {
    const a = fresh(), b = fresh();
    for (const id of [1, 2, 3, 4]) {
      a.plants[id].state = 'mature';
      b.plants[id].state = 'mature';
      b.plants[id].lastCareDay = -id;
    }
    const first = advanceGardenDay(a, '2026-12-02', qs);
    expect(first.wilted).toHaveLength(4);
    expect(advanceGardenDay(b, '2026-12-02', qs)).toEqual(first);
  });

  it('applies an adjustable wilt cap each day and accumulates untended plants', () => {
    const s=fresh();
    for (const q of qs) s.plants[q.id].state='mature';
    const tuning={dailyWiltFraction:0.2,minWiltsPerDay:1,maxWiltsPerDay:1};
    const summary=advanceGardenDay(s,'2026-12-04',qs,3,tuning);
    expect(new Set(summary.wilted).size).toBe(3);
    expect(Object.values(s.plants).filter(p=>p.state==='wilting')).toHaveLength(3);
    expect(advanceGardenDay(s,'2026-12-05',qs,1,{...tuning,maxWiltsPerDay:0}).wilted).toEqual([]);
  });

  it('wilts twenty percent daily, bounded by five and thirty and available healthy plants', () => {
    const manyQs = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, points: 10 as const, region: 'field' }));
    const s = createGarden(8, '2026-12-01', [10], manyQs);
    for (const q of manyQs) s.plants[q.id].state = 'mature';
    const first = advanceGardenDay(s, '2026-12-02', manyQs);
    expect(first.wilted).toHaveLength(10);
    expect(advanceGardenDay(s, '2026-12-03', manyQs).wilted).toHaveLength(10);

    const smallQs = manyQs.slice(0, 10);
    const small = createGarden(8, '2026-12-01', [10], smallQs);
    for (const q of smallQs) small.plants[q.id].state = 'mature';
    expect(advanceGardenDay(small, '2026-12-02', smallQs).wilted).toHaveLength(5);

    const cappedQs = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, points: 10 as const, region: 'field' }));
    const capped = createGarden(8, '2026-12-01', [10], cappedQs);
    for (const q of cappedQs) capped.plants[q.id].state = 'mature';
    expect(advanceGardenDay(capped, '2026-12-02', cappedQs).wilted).toHaveLength(30);

    const unavailableQs = manyQs.slice(0, 12);
    const unavailable = createGarden(8, '2026-12-01', [10], unavailableQs);
    for (const q of unavailableQs.slice(0, 2)) unavailable.plants[q.id].state = 'mature';
    for (const q of unavailableQs.slice(2)) unavailable.plants[q.id].state = 'wilting';
    expect(advanceGardenDay(unavailable, '2026-12-02', unavailableQs).wilted).toHaveLength(2);
    expect(advanceGardenDay(unavailable, '2026-12-03', unavailableQs).wilted).toEqual([]);

    applyAnswer(unavailable, unavailableQs[0], true, unavailableQs, { action: 'water' });
    expect(unavailable.plants[1].state).toBe('mature');
    expect(advanceGardenDay(unavailable, '2026-12-04', unavailableQs).wilted).toEqual([1]);
  });
});
