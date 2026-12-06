import { describe, expect, it } from 'vitest';
import rawQuestions from '../../src/data/jbq.json';
import { generateRandomIsland, randomIslandSettings, starterQuestions, topicsFromQuestions } from './islandGenerator';
import { gardenEdition, gardenEditionQuestions, gardenPlantTier } from './editions';
import { parseGardenLayout, type GardenQuestion } from './world';

const questions = [...(rawQuestions as GardenQuestion[])].sort((a, b) => a.id - b.id);

// Keep the suite fast: a handful of fixed seeds is enough to exercise the full
// attempt loop, water placement and partitioning without a slow test run.
const SEEDS = ['garden-1', 'island-two', 'seed-three', 'northwind', 'calendar-4', 'plot-five', 'sixth-try', 'orchard-7'];

describe('topicsFromQuestions', () => {
  it('groups the real question bank into 30 regions, preserving ascending-id first-seen order', () => {
    const topics = topicsFromQuestions(questions);
    expect(topics).toHaveLength(30);
    expect(topics.reduce((n, t) => n + t.questions.length, 0)).toBe(576);
    const expectedOrder: string[] = [];
    for (const q of questions) if (!expectedOrder.includes(q.region)) expectedOrder.push(q.region);
    expect(topics.map(t => t.id)).toEqual(expectedOrder);
    for (const topic of topics) for (const q of topic.questions) {
      expect(questions.find(real => real.id === q.id)?.region).toBe(topic.id);
    }
  });

  it.each(['basics-2027', 'basics-2028'] as const)('carries reviewed plant tiers for %s topics', id => {
    const edition = gardenEdition(id);
    const basics = gardenEditionQuestions(edition);
    const topics = topicsFromQuestions(basics, edition);
    expect(topics).toHaveLength(8);
    expect(topics.flatMap(topic => topic.questions)).toHaveLength(144);
    for (const topic of topics) {
      expect(topic.questions.map(q => q.tier)).toEqual(topic.questions.map(q => gardenPlantTier(edition, basics.find(row => row.id === q.id)!)));
    }
  });
});

describe('starterQuestions', () => {
  it('chooses five distinct eligible regions and six enabled questions in each deterministically', () => {
    const first = starterQuestions('starter-seed', questions, [10, 20, 30]);
    const second = starterQuestions('starter-seed', questions, [10, 20, 30]);
    expect(first).toEqual(second);
    expect(new Set(first.map(q => q.region)).size).toBe(5);
    for (const region of new Set(first.map(q => q.region))) {
      expect(first.filter(q => q.region === region)).toHaveLength(6);
    }
    expect(first.every(q => [10, 20, 30].includes(q.points))).toBe(true);
  });

  it('uses only enabled questions and gracefully returns fewer than five regions', () => {
    const onlyRegion = questions.filter(q => q.region === questions[0].region);
    const selected = starterQuestions('one-region', onlyRegion, [10, 20, 30]);
    expect(new Set(selected.map(q => q.region))).toEqual(new Set([questions[0].region]));
    expect(selected).toHaveLength(6);
    const tenPointOnly = starterQuestions('ten-only', questions, [10]);
    expect(tenPointOnly.every(q => q.points === 10)).toBe(true);
  });

  it('returns no starters when no region has six enabled questions', () => {
    const selected = starterQuestions('too-few', questions.slice(0, 5), [10, 20, 30]);
    expect(selected).toEqual([]);
  });
});

describe('randomIslandSettings', () => {
  it('keeps every value inside its 20%-80% band across many draws', () => {
    let counter = 0;
    const random = () => { counter = (counter + 1) % 997; return counter / 997; };
    for (let draw = 0; draw < 200; draw++) {
      const s = randomIslandSettings(random);
      expect(s.aspect).toBeGreaterThanOrEqual(0.75 + 0.2 * (1.55 - 0.75) - 1e-9);
      expect(s.aspect).toBeLessThanOrEqual(0.75 + 0.8 * (1.55 - 0.75) + 1e-9);
      expect(s.coast).toBeGreaterThanOrEqual(0.2 - 1e-9);
      expect(s.coast).toBeLessThanOrEqual(0.8 + 1e-9);
      expect(s.seams).toBeGreaterThanOrEqual(0.2 - 1e-9);
      expect(s.seams).toBeLessThanOrEqual(0.8 + 1e-9);
      expect(s.lakes).toBeGreaterThanOrEqual(0);
      expect(s.lakes).toBeLessThanOrEqual(3);
      expect(Number.isInteger(s.lakes)).toBe(true);
      expect(s.inlets).toBeGreaterThanOrEqual(0);
      expect(s.inlets).toBeLessThanOrEqual(3);
      expect(Number.isInteger(s.inlets)).toBe(true);
      expect(typeof s.connect).toBe('boolean');
    }
  });
});

describe('generateRandomIsland', () => {
  it('keeps the fixed-seed JBQ layout regression baseline', async () => {
    const { createHash } = await import('node:crypto');
    const expected: Array<[string, number, string]> = [
      ['garden-1', 61740, '7660676c59a09a47483b382ea8ddfb4fbc88d844f448d53561b3ade9f7a01709'],
      ['island-two', 62148, 'f08020b29fceb3afbc4d4e1128358a84746eba03e69b610950ce6db53c3ca8f1'],
      ['seed-three', 61718, '2a1a7c1f0b9017eaa96cb198ffd9c9b83a478ac11de4b4fea4dd8780ea650997'],
    ];
    const observed: Array<[string, number, string]> = [];
    for (const [seed] of expected) {
      const json = JSON.stringify(generateRandomIsland(seed, questions));
      observed.push([seed, json.length, createHash('sha256').update(json).digest('hex')]);
    }
    expect(observed).toEqual(expected);
  });

  it.each(['basics-2027', 'basics-2028'] as const)('generates validated Basics islands sorted by plant tier for %s', id => {
    const edition = gardenEdition(id);
    const basics = gardenEditionQuestions(edition);
    for (const seed of [`${id}-garden-1`, `${id}-garden-2`, `${id}-garden-3`]) {
      const layout = generateRandomIsland(seed, basics, edition);
      const parsed = parseGardenLayout(JSON.stringify(layout), basics);
      expect(parsed.cells.filter(cell => cell.type === 'question')).toHaveLength(144);
      expect(parsed.cells.filter(cell => cell.type === 'plaza')).toHaveLength(8);
      for (const region of new Set(basics.map(question => question.region))) {
        const actual = parsed.cells.filter(cell => cell.type === 'question' && cell.region === region)
          .map(cell => cell.type === 'question' ? cell.questionId : 0);
        const ranked = actual.map(questionId => tierRank(gardenPlantTier(edition, basics.find(question => question.id === questionId)!)));
        expect(actual.slice().sort((a, b) => a - b)).toEqual(basics.filter(question => question.region === region).map(question => question.id));
        expect(ranked).toEqual(ranked.slice().sort((a, b) => a - b));
      }
    }
  });

  it('produces a layout that passes the real validator, for several fixed seeds', () => {
    for (const seed of SEEDS) {
      const layout = generateRandomIsland(seed, questions);
      const parsed = parseGardenLayout(JSON.stringify(layout), questions);
      const byType = (type: string) => parsed.cells.filter(c => c.type === type).length;
      expect(byType('question')).toBe(576);
      expect(byType('plaza')).toBe(30);
      expect(byType('home')).toBe(7);
    }
  });

  it('is deterministic: the same seed generates byte-identical JSON twice', () => {
    const seed = SEEDS[0];
    const first = JSON.stringify(generateRandomIsland(seed, questions));
    const second = JSON.stringify(generateRandomIsland(seed, questions));
    expect(first).toBe(second);
  });
});

function tierRank(tier: 'flower' | 'shrub' | 'tree'): number {
  return tier === 'flower' ? 0 : tier === 'shrub' ? 1 : 2;
}
