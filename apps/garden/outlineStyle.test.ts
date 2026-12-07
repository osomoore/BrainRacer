import { describe, expect, it } from 'vitest';
import { regionOutlineStyle } from './outlineStyle';
import type { GardenTile } from './world';

const tile = (overrides: Partial<GardenTile>): GardenTile =>
  ({ q: 0, r: 0, kind: 'question', territory: 0, ...overrides }) as GardenTile;

describe('regionOutlineStyle', () => {
  it('reads the plant tier when present: flower green, shrub yellow, tree red', () => {
    expect(regionOutlineStyle(tile({ plant: { kind: 'flower', variety: 'a', color: 0 } }))).toBe('10');
    expect(regionOutlineStyle(tile({ plant: { kind: 'shrub', variety: 'a', color: 0 } }))).toBe('20');
    expect(regionOutlineStyle(tile({ plant: { kind: 'tree', variety: 'a', color: 0 } }))).toBe('30');
  });

  it('matches regular JBQ point values when a question tile has no plant yet', () => {
    expect(regionOutlineStyle(tile({ question: { id: 1, points: 10, region: 'r' } }))).toBe('10');
    expect(regionOutlineStyle(tile({ question: { id: 1, points: 20, region: 'r' } }))).toBe('20');
    expect(regionOutlineStyle(tile({ question: { id: 1, points: 30, region: 'r' } }))).toBe('30');
  });

  it('falls back to 20 for a question tile with neither plant nor question', () => {
    expect(regionOutlineStyle(tile({}))).toBe('20');
  });

  it('prefers the plant tier over a mismatched point value, e.g. a Basics hard question stored at 10 points', () => {
    const basicsHardTile = tile({
      question: { id: 1, points: 10, region: 'r' },
      plant: { kind: 'tree', variety: 'a', color: 0 },
    });
    expect(regionOutlineStyle(basicsHardTile)).toBe('30');
  });

  it('keeps plaza and land styles independent of plant/question data', () => {
    expect(regionOutlineStyle(tile({ kind: 'decoration', plant: { kind: 'tree', variety: 'a', color: 0 } }))).toBe('plaza');
    expect(regionOutlineStyle(tile({ kind: 'land', plant: { kind: 'tree', variety: 'a', color: 0 } }))).toBe('land');
  });
});
