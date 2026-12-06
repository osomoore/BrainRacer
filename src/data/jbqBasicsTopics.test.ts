import { describe, expect, it } from 'vitest';
import questions from './jbq.json';
import {
  JBQ_BASICS_EASY_MAX_WORDS, JBQ_BASICS_EDITION_IDS, JBQ_BASICS_QUESTION_RANGE, JBQ_BASICS_REGIONS,
  jbqAnswerWordCount, jbqBasicsDifficulties, jbqBasicsEditionOf, jbqBasicsRegion, jbqBasicsRegionFor,
  type JbqBasicsEditionId,
} from './jbqBasicsTopics';

const rows = questions as Array<{ id: number; points: number; type: string; a: string; difficulty?: string }>;
const tens = rows.filter(row => row.points === 10);
const byId = new Map(rows.map(row => [row.id, row]));

describe('JBQ Basics regions', () => {
  it.each(JBQ_BASICS_EDITION_IDS)('%s covers its 144 questions exactly once', edition => {
    const [from, to] = JBQ_BASICS_QUESTION_RANGE[edition];
    const all = JBQ_BASICS_REGIONS[edition].flatMap(region => region.ids);
    expect(all).toHaveLength(144);
    expect(new Set(all).size).toBe(144);
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 144 }, (_, i) => from + i));
    expect(to - from).toBe(143);
  });

  it.each(JBQ_BASICS_EDITION_IDS)('%s has eight regions with unique keys and labels', edition => {
    const regions = JBQ_BASICS_REGIONS[edition];
    expect(regions).toHaveLength(8);
    expect(new Set(regions.map(r => r.id)).size).toBe(8);
    expect(new Set(regions.map(r => r.label)).size).toBe(8);
    for (const region of regions) expect(region.ids).toEqual([...region.ids].sort((a, b) => a - b));
  });

  it('the two editions together are exactly the 10-point questions', () => {
    const all = JBQ_BASICS_EDITION_IDS.flatMap(edition => JBQ_BASICS_REGIONS[edition].flatMap(r => r.ids));
    expect([...all].sort((a, b) => a - b)).toEqual(tens.map(row => row.id).sort((a, b) => a - b));
  });

  it('maps question numbers to their edition', () => {
    expect(jbqBasicsEditionOf(1)).toBe('basics-2028');
    expect(jbqBasicsEditionOf(144)).toBe('basics-2028');
    expect(jbqBasicsEditionOf(145)).toBe('basics-2027');
    expect(jbqBasicsEditionOf(288)).toBe('basics-2027');
    expect(jbqBasicsEditionOf(289)).toBeUndefined();
  });

  it('looks up a region, and refuses a question the edition does not study', () => {
    expect(jbqBasicsRegion('basics-2028', 1)).toBe('bible_and_its_books');
    expect(jbqBasicsRegion('basics-2027', 211)).toBe('the_cross_and_the_resurrection');
    expect(jbqBasicsRegionFor('basics-2028', 200)).toBeUndefined();
    expect(() => jbqBasicsRegion('basics-2028', 200)).toThrow(/No basics-2028 region/);
  });

  // The reviewed region sizes (2026-12-06). Uneven on purpose: the themes do not
  // divide 144 evenly, and mis-filing questions to even them out was rejected.
  const SIZES: Record<JbqBasicsEditionId, Record<string, number>> = {
    'basics-2028': {
      bible_and_its_books: 22, creation_and_the_early_world: 17, abraham_and_isaac: 13,
      jacob_and_joseph: 16, moses_and_the_exodus: 16, commandments_and_worship: 17,
      wilderness_to_the_promised_land: 20, judges_and_kings: 23,
    },
    'basics-2027': {
      kings_and_prophets: 24, jesus_birth_and_the_disciples: 23, jesus_teachings_and_miracles: 19,
      the_cross_and_the_resurrection: 17, the_early_church: 17, paul_and_the_letters: 13,
      salvation_and_doctrine: 17, christian_living: 14,
    },
  };

  it.each(JBQ_BASICS_EDITION_IDS)('%s keeps the reviewed region sizes', edition => {
    const sizes = Object.fromEntries(JBQ_BASICS_REGIONS[edition].map(r => [r.id, r.ids.length]));
    expect(sizes).toEqual(SIZES[edition]);
  });
});

describe('JBQ Basics difficulty tiers', () => {
  it('tiers every 10-point question and no others', () => {
    expect(rows.filter(row => row.difficulty)).toHaveLength(288);
    expect(tens.every(row => !!row.difficulty)).toBe(true);
    expect(rows.filter(row => row.points !== 10).every(row => !row.difficulty)).toBe(true);
  });

  it('the generated data matches the rule', () => {
    const computed = jbqBasicsDifficulties(tens);
    for (const row of tens) expect(row.difficulty).toBe(computed.get(row.id));
  });

  it('every quotation question is a tree', () => {
    for (const row of tens.filter(r => r.type === 'quote')) expect(row.difficulty).toBe('hard');
  });

  it('gives every region at least one tree', () => {
    for (const edition of JBQ_BASICS_EDITION_IDS) {
      for (const region of JBQ_BASICS_REGIONS[edition]) {
        const trees = region.ids.filter(id => byId.get(id)!.difficulty === 'hard');
        expect(trees.length, `${edition}/${region.id}`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('splits easy from medium on the region cutoff', () => {
    for (const edition of JBQ_BASICS_EDITION_IDS) {
      for (const region of JBQ_BASICS_REGIONS[edition]) {
        const cutoff = region.easyMaxWords ?? JBQ_BASICS_EASY_MAX_WORDS;
        for (const id of region.ids) {
          const row = byId.get(id)!;
          if (row.difficulty === 'hard') continue;
          const expected = jbqAnswerWordCount(row.a) <= cutoff ? 'easy' : 'medium';
          expect(row.difficulty, `Q${id}`).toBe(expected);
        }
      }
    }
  });

  it('a region with no quotation grows its longest answer as the tree', () => {
    // Abraham and Isaac has no quotation; Q40 has its longest answer.
    const region = JBQ_BASICS_REGIONS['basics-2028'].find(r => r.id === 'abraham_and_isaac')!;
    expect(region.ids.some(id => byId.get(id)!.type === 'quote')).toBe(false);
    expect(region.ids.filter(id => byId.get(id)!.difficulty === 'hard')).toEqual([40]);
  });

  it('keeps the reviewed flower/bush/tree balance', () => {
    const tally = (edition: JbqBasicsEditionId) => {
      const counts = { easy: 0, medium: 0, hard: 0 };
      for (const region of JBQ_BASICS_REGIONS[edition]) {
        for (const id of region.ids) counts[byId.get(id)!.difficulty as keyof typeof counts]++;
      }
      return counts;
    };
    expect(tally('basics-2028')).toEqual({ easy: 83, medium: 50, hard: 11 });
    expect(tally('basics-2027')).toEqual({ easy: 75, medium: 60, hard: 9 });
  });

  it('counts answer words without being thrown by padding', () => {
    expect(jbqAnswerWordCount('  66  ')).toBe(1);
    expect(jbqAnswerWordCount('Shem, Ham and Japheth')).toBe(4);
  });
});
