import { describe, expect, it } from 'vitest';
import { wildHorseLook } from './horseLooks';

describe('wild horse looks', () => {
  it('gives each number tier varied, stable looks across horse identities', () => {
    for (const number of [0, 9, 10, 19, 20, 39, 40, 69, 70, 109, 110, 144]) {
      const herd = [0, 1, 2, 3].map(id => wildHorseLook(number, id));
      expect(new Set(herd.map(look => look.coat)).size).toBe(4);
      herd.forEach((look, id) => expect(wildHorseLook(number, id)).toBe(look));
    }
  });

  it('gives each higher band a taller silhouette and a fuller mane without enlarging its footprint', () => {
    const stages = [9, 10, 20, 40, 70, 110].map(number => wildHorseLook(number, 0));
    for (const [index, look] of stages.entries()) {
      expect(look.width).toBeLessThanOrEqual(1);
      expect(look.length).toBeLessThanOrEqual(1);
      if (index === 0) continue;
      expect(look.height).toBeGreaterThan(stages[index - 1].height);
      expect(look.flow).toBeGreaterThan(stages[index - 1].flow);
    }
  });
});
