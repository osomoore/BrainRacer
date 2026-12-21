import { describe, expect, it } from 'vitest';
import { catalogHorse, horseCatalog } from './catalog';

describe('Number Ranch horse catalog', () => {
  it('defines all 100 horse types in numeric order with bounded natural stats', () => {
    expect(horseCatalog).toHaveLength(100);
    expect(horseCatalog.map(horse => horse.number)).toEqual(Array.from({ length: 100 }, (_, index) => index + 1));
    for (const horse of horseCatalog) {
      expect(horse.name).not.toBe('');
      expect(Object.values(horse.stats).every(value => Number.isInteger(value) && value >= 0 && value <= 100)).toBe(true);
      expect(horse.appearance.bodyColor).toMatch(/^#[\da-f]{6}$/i);
    }
  });

  it('returns only exact catalog numbers and preserves structured markings', () => {
    expect(catalogHorse(0)).toBeUndefined();
    expect(catalogHorse(101)).toBeUndefined();
    expect(catalogHorse(19)?.body).toBe('Lean');
    expect(catalogHorse(91)?.appearance.faceMarking).toBe('star');
    expect(catalogHorse(91)?.appearance.legMarkings).toHaveLength(3);
    expect(catalogHorse(98)?.appearance.finish).toBe('metallic');
  });
});
