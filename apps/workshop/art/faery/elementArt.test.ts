import { describe, expect, it } from 'vitest';
import { FAERY_VARIANTS } from '../../content/faery/variants';
import { elementFx, elementTint } from './elementArt';

const elementVariants = FAERY_VARIANTS.filter((v) => v.aspect === 'element').map((v) => v.id);

describe('elementArt', () => {
  it('has exactly the five element variants from the catalog', () => {
    expect(elementVariants.sort()).toEqual(['element.earth', 'element.fire', 'element.ice', 'element.water', 'element.wind'].sort());
  });

  it('gives every element variant a distinct tint', () => {
    const tints = elementVariants.map((id) => elementTint(id));
    for (const t of tints) {
      expect(t).not.toBeNull();
      expect(Number.isInteger(t)).toBe(true);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThanOrEqual(0xffffff);
    }
    expect(new Set(tints).size).toBe(tints.length);
  });

  it('gives every element variant a particle preset', () => {
    const kinds = ['leaves', 'sparkle', 'snow', 'bubbles', 'dust', 'drops', 'mud', 'splash', 'confetti', 'smoke', 'hay', 'hearts', 'notes'];
    for (const id of elementVariants) {
      const fx = elementFx(id);
      expect(fx, id).not.toBeNull();
      expect(kinds).toContain(fx?.kind);
    }
  });

  it('returns null for unknown variants', () => {
    expect(elementTint('element.nope')).toBeNull();
    expect(elementFx('element.nope')).toBeNull();
  });
});
