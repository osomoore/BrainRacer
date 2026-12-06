import { describe, expect, it } from 'vitest';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { JBQ_GARDEN_TOPICS, jbqGardenRegion } from '../../src/data/jbqGardenTopics';
import { JBQ_BASICS_REGIONS } from '../../src/data/jbqBasicsTopics';
import {
  GARDEN_EDITIONS, GARDEN_EDITION_IDS, gardenEdition, gardenEditionFocusRange, gardenEditionQuestions,
  gardenEditionRegionKeys, gardenEditionRegions, gardenEditionTerritory, gardenNewQuestionIds,
  gardenPlantTier, gardenStudyIds, isGardenBasics, isGardenEditionId,
} from './editions';
import type { ScheduleInput } from './world';

const jbq = GARDEN_EDITIONS.jbq;
const b2027 = GARDEN_EDITIONS['basics-2027'];
const b2028 = GARDEN_EDITIONS['basics-2028'];
const schedule = JBQ_SCHEDULE as readonly ScheduleInput[];

describe('edition descriptors', () => {
  it('offers regular JBQ then the two Basics seasons', () => {
    expect(GARDEN_EDITION_IDS).toEqual(['jbq', 'basics-2027', 'basics-2028']);
    expect(GARDEN_EDITION_IDS.map(id => GARDEN_EDITIONS[id].label))
      .toEqual(['JBQ', 'JBQ Basics 2027', 'JBQ Basics 2028']);
  });

  it('only JBQ lets the player switch point levels', () => {
    expect(jbq.allowsPointLevels).toBe(true);
    expect(jbq.pointLevels).toEqual([10, 20, 30]);
    for (const edition of [b2027, b2028]) {
      expect(edition.allowsPointLevels).toBe(false);
      expect(edition.pointLevels).toEqual([10]);
      expect(isGardenBasics(edition)).toBe(true);
    }
    expect(isGardenBasics(jbq)).toBe(false);
  });

  it('falls back to regular JBQ for a save with no or an unknown edition', () => {
    expect(gardenEdition(undefined).id).toBe('jbq');
    expect(gardenEdition('basics-2029').id).toBe('jbq');
    expect(gardenEdition('basics-2027').id).toBe('basics-2027');
    expect(isGardenEditionId('jbq')).toBe(true);
    expect(isGardenEditionId('nope')).toBe(false);
  });
});

describe('gardenEditionQuestions', () => {
  it('gives regular JBQ all 576 questions with their JBQ regions', () => {
    const rows = gardenEditionQuestions(jbq);
    expect(rows).toHaveLength(576);
    expect(rows.map(row => row.id)).toEqual(Array.from({ length: 576 }, (_, i) => i + 1));
    for (const row of rows) expect(row.region).toBe(jbqGardenRegion(row.id));
  });

  it('gives each Basics edition its own 144 questions and regions', () => {
    for (const edition of [b2027, b2028]) {
      const rows = gardenEditionQuestions(edition);
      const [from, to] = edition.questionRange;
      expect(rows).toHaveLength(144);
      expect(rows.map(row => row.id)).toEqual(Array.from({ length: 144 }, (_, i) => from + i));
      expect(rows.every(row => row.points === 10)).toBe(true);
      expect(to - from).toBe(143);
      const keys = new Set(JBQ_BASICS_REGIONS[edition.basics!].map(region => region.id));
      expect(new Set(rows.map(row => row.region))).toEqual(keys);
    }
  });

  it('keeps the question wording and leaves the shared rows untouched', () => {
    const basics = gardenEditionQuestions(b2028).find(row => row.id === 1)!;
    const regular = gardenEditionQuestions(jbq).find(row => row.id === 1)!;
    expect(basics.q).toBe(regular.q);
    expect(basics.a).toBe(regular.a);
    expect(basics.region).toBe('bible_and_its_books');
    expect(regular.region).toBe('the_bible_and_its_authority');
  });

  it('returns the same cached array for repeat calls', () => {
    expect(gardenEditionQuestions(b2027)).toBe(gardenEditionQuestions(b2027));
  });

  it('lists the regions an edition uses', () => {
    expect(gardenEditionRegions(jbq)).toBe(JBQ_GARDEN_TOPICS);
    expect(gardenEditionRegionKeys(b2027)).toHaveLength(8);
    expect(gardenEditionRegionKeys(jbq)).toHaveLength(30);
    expect(gardenEditionRegions(b2028)['judges_and_kings']).toBe('Judges and Kings');
  });
});

describe('gardenPlantTier', () => {
  it('uses the point value on regular JBQ', () => {
    expect(gardenPlantTier(jbq, { points: 10 })).toBe('flower');
    expect(gardenPlantTier(jbq, { points: 20 })).toBe('shrub');
    expect(gardenPlantTier(jbq, { points: 30 })).toBe('tree');
    // A difficulty tier in the data must not change the regular game.
    expect(gardenPlantTier(jbq, { points: 10, difficulty: 'hard' })).toBe('flower');
  });

  it('uses the reviewed tier on Basics', () => {
    expect(gardenPlantTier(b2028, { points: 10, difficulty: 'easy' })).toBe('flower');
    expect(gardenPlantTier(b2028, { points: 10, difficulty: 'medium' })).toBe('shrub');
    expect(gardenPlantTier(b2028, { points: 10, difficulty: 'hard' })).toBe('tree');
    expect(gardenPlantTier(b2028, { points: 10 })).toBe('flower');
  });

  it('grows every Basics region a mix with at least one tree', () => {
    for (const edition of [b2027, b2028]) {
      const rows = gardenEditionQuestions(edition);
      const byRegion = new Map<string, string[]>();
      for (const row of rows) {
        const tiers = byRegion.get(row.region) ?? [];
        tiers.push(gardenPlantTier(edition, row));
        byRegion.set(row.region, tiers);
      }
      expect(byRegion.size).toBe(8);
      for (const [region, tiers] of byRegion) {
        expect(tiers.filter(tier => tier === 'tree').length, `${edition.id}/${region}`).toBeGreaterThanOrEqual(1);
        expect(tiers.filter(tier => tier === 'flower').length, `${edition.id}/${region}`).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('gardenEditionTerritory', () => {
  it('matches the four JBQ meets, highest ids in the first band', () => {
    expect(gardenEditionTerritory(jbq, { id: 288, points: 10 })).toBe(0);
    expect(gardenEditionTerritory(jbq, { id: 216, points: 10 })).toBe(1);
    expect(gardenEditionTerritory(jbq, { id: 144, points: 10 })).toBe(2);
    expect(gardenEditionTerritory(jbq, { id: 72, points: 10 })).toBe(3);
    expect(gardenEditionTerritory(jbq, { id: 1, points: 10 })).toBe(3);
    expect(gardenEditionTerritory(jbq, { id: 576, points: 30 })).toBe(0);
    expect(gardenEditionTerritory(jbq, { id: 481, points: 30 })).toBe(3);
  });

  it('bands each Basics edition into four equal slices', () => {
    expect(gardenEditionTerritory(b2027, { id: 288, points: 10 })).toBe(0);
    expect(gardenEditionTerritory(b2027, { id: 253, points: 10 })).toBe(0);
    expect(gardenEditionTerritory(b2027, { id: 252, points: 10 })).toBe(1);
    expect(gardenEditionTerritory(b2027, { id: 145, points: 10 })).toBe(3);
    expect(gardenEditionTerritory(b2028, { id: 144, points: 10 })).toBe(0);
    expect(gardenEditionTerritory(b2028, { id: 1, points: 10 })).toBe(3);
  });

  it('uses all four bands roughly evenly on Basics', () => {
    for (const edition of [b2027, b2028]) {
      const counts = [0, 0, 0, 0];
      for (const row of gardenEditionQuestions(edition)) counts[gardenEditionTerritory(edition, row)]++;
      expect(counts).toEqual([36, 36, 36, 36]);
    }
  });
});

describe('gardenEditionFocusRange', () => {
  it('leaves regular JBQ on its own schedule', () => {
    expect(gardenEditionFocusRange(jbq, 'all', '2026-11-22', 10)).toEqual({ from: 1, to: 288 });
    expect(gardenEditionFocusRange(jbq, 'all', '2026-11-22', 30)).toEqual({ from: 481, to: 576 });
    expect(gardenEditionFocusRange(jbq, 'week', '2026-11-22', 10)).toEqual({ from: 145, to: 168 });
  });

  it('reads the Basics tables, and ignores the point level', () => {
    expect(gardenEditionFocusRange(b2027, 'week', '2027-11-14')).toEqual({ from: 257, to: 272 });
    expect(gardenEditionFocusRange(b2027, 'month', '2027-11-14')).toEqual({ from: 145, to: 288 });
    expect(gardenEditionFocusRange(b2027, 'all', '2027-11-14')).toEqual({ from: 145, to: 288 });
    expect(gardenEditionFocusRange(b2028, 'week', '2028-10-20')).toEqual({ from: 33, to: 64 });
    expect(gardenEditionFocusRange(b2028, 'all', '2028-10-20')).toEqual({ from: 1, to: 144 });
  });
});

describe('gardenStudyIds', () => {
  it('unions the focused, switched-on levels on regular JBQ', () => {
    const book = gardenEditionQuestions(jbq);
    const ids = gardenStudyIds({
      edition: jbq, book, mode: 'week', date: '2026-11-22', enabled: [10, 20, 30], focusPoints: [10, 30],
    });
    expect([...ids].every(id => (id >= 145 && id <= 168) || (id >= 529 && id <= 536))).toBe(true);
    expect(ids.size).toBe(24 + 8);
  });

  it('skips a level that is focused but switched off', () => {
    const book = gardenEditionQuestions(jbq);
    const ids = gardenStudyIds({
      edition: jbq, book, mode: 'week', date: '2026-11-22', enabled: [20], focusPoints: [10, 20],
    });
    expect([...ids].every(id => id >= 385 && id <= 400)).toBe(true);
  });

  it('uses the whole focus range on Basics', () => {
    const book = gardenEditionQuestions(b2027);
    expect(gardenStudyIds({ edition: b2027, book, mode: 'week', date: '2027-11-21' }).size).toBe(16);
    expect(gardenStudyIds({ edition: b2027, book, mode: 'month', date: '2027-11-21' }).size).toBe(144);
    expect(gardenStudyIds({ edition: b2027, book, mode: 'all', date: '2027-11-21' }).size).toBe(144);
    // Before the season, the opening weekly assignment.
    expect([...gardenStudyIds({ edition: b2027, book, mode: 'week', date: '2026-12-06' })])
      .toEqual(Array.from({ length: 32 }, (_, i) => 145 + i));
  });

  it('ignores regular point filters on Basics', () => {
    const book = gardenEditionQuestions(b2028);
    const ids = gardenStudyIds({ edition: b2028, book, mode: 'all', date: '2028-01-01', enabled: [], focusPoints: [] });
    expect([...ids]).toEqual(book.map(q => q.id));
  });

  it('only ever studies questions that are in the book', () => {
    const book = gardenEditionQuestions(b2028).filter(row => row.id <= 20);
    const ids = gardenStudyIds({ edition: b2028, book, mode: 'week', date: '2028-01-01' });
    expect([...ids]).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });
});

describe('gardenNewQuestionIds', () => {
  it('reads the schedule row for regular JBQ', () => {
    const rows = gardenEditionQuestions(jbq);
    const ids = gardenNewQuestionIds(jbq, rows, '2026-11-22', schedule);
    expect(ids.filter(id => id <= 288)).toEqual(Array.from({ length: 24 }, (_, i) => 145 + i));
  });

  it('reads the weekly focus for Basics, and needs no schedule', () => {
    const rows = gardenEditionQuestions(b2028);
    expect(gardenNewQuestionIds(b2028, rows, '2028-11-12')).toEqual(Array.from({ length: 16 }, (_, i) => 113 + i));
    expect(gardenNewQuestionIds(b2028, rows, '2028-12-31')).toHaveLength(144);
  });
});
