import { describe, expect, it } from 'vitest';
import { createGarden } from './rules';
import { gardenEditionQuestions, GARDEN_EDITIONS } from './editions';
import { gardenStatistics } from './gardenStatistics';
import type { GardenQuestion, GardenState } from './rules';

const questionRows: GardenQuestion[] = [
  { id: 1, points: 10, region: 'Alpha' }, { id: 2, points: 10, region: 'Alpha' },
  { id: 3, points: 20, region: 'Beta' }, { id: 4, points: 20, region: 'Beta' },
  { id: 5, points: 30, region: 'Hidden' },
];

function garden(): GardenState {
  const plant = (state: 'wild' | 'seedling' | 'young' | 'wilting' | 'mature', variety: string, wiltedFrom?: 'seedling' | 'young' | 'mature') => ({
    state, kind: { variety, color: 0x88aa66 }, plantedDay: 0, lastCareDay: 0,
    matureCareCount: 0, youngCareCount: 0, ...(wiltedFrom ? { wiltedFrom } : {}),
  });
  return {
    seed: 1, day: 4, realDate: '2026-12-01', enabled: [10, 20], plants: {
      1: plant('mature', 'sunflower'), 2: plant('wilting', 'sunflower', 'mature'),
      3: plant('young', 'rose'), 4: plant('wild', 'oak'), 5: plant('mature', 'oak'),
    }, seeds: [], position: '0,0', unlocked: [], decorations: {}, paths: [], progress: {
      1: { quoteIndex: 1 }, 2: { quoteIndex: 2 }, 3: { quoteIndex: 4 }, 4: { quoteIndex: 0 }, 5: { quoteIndex: 99 },
    },
  };
}

describe('gardenStatistics', () => {
  it('summarizes placed enabled questions, plant maturity, regional activity, and favorite species', () => {
    const stats = gardenStatistics(garden(), questionRows);
    expect(stats.regions).toEqual([
      { region: 'Alpha', developed: 2, total: 2, actions: 3, development: 1 },
      { region: 'Beta', developed: 1, total: 2, actions: 4, development: .5 },
    ]);
    expect(stats.completedRegions).toBe(1);
    expect(stats.development).toBe(.75);
    expect(stats.maturity).toBeCloseTo(8 / 9);
    expect(stats.mature).toBe(1);
    expect(stats.wilted).toBe(1);
    expect(stats.activeRegion?.region).toBe('Beta');
    expect(stats.favoritePlant?.species).toBe('sunflower');
    expect(stats.favorites).toEqual([
      { category: 'flower', species: 'sunflower', name: 'Sunflower', count: 2 },
      { category: 'shrub', species: 'rose', name: 'Rose', count: 1 },
      { category: 'tree', name: 'Trees', count: 0 },
    ]);
  });

  it.each(['basics-2027', 'basics-2028'] as const)('counts eight regions and sparse trees for %s', id => {
    const edition = GARDEN_EDITIONS[id];
    const questions = gardenEditionQuestions(edition);
    const state = createGarden(1, '2028-01-01', edition.pointLevels, questions, id);
    for (const q of questions.filter(q => q.difficulty === 'hard')) {
      state.plants[q.id].state = 'seedling';
      state.plants[q.id].kind.variety = 'oak';
    }
    const stats = gardenStatistics(state, questions);
    expect(stats.regions).toHaveLength(8);
    expect(stats.regions.reduce((sum, region) => sum + region.total, 0)).toBe(144);
    expect(stats.favorites.find(favorite => favorite.category === 'tree')?.count).toBeGreaterThanOrEqual(8);
    expect(stats.development).toBeGreaterThan(0);
    expect(stats.completedRegions).toBe(0);
  });

  it('uses deterministic alphabetical ties and handles an empty garden', () => {
    const state = garden();
    state.progress[3].quoteIndex = 3;
    expect(gardenStatistics(state, questionRows).activeRegion?.region).toBe('Alpha');
    state.progress = {};
    const stats = gardenStatistics(state, questionRows);
    expect(stats.activeRegion).toBeUndefined();
    expect(gardenStatistics({ ...state, enabled: [] }, questionRows)).toMatchObject({
      regions: [], completedRegions: 0, development: 0, maturity: 0, planted: 0, wilted: 0,
      favorites: expect.arrayContaining([{ category: 'flower', name: 'Flowers', count: 0 }]),
    });
  });
});
