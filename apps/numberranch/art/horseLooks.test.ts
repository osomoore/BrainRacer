import { describe, expect, it } from 'vitest';
import { horseName, wildHorseLook } from './horseLooks';

describe('Number Ranch catalog looks', () => {
  it('keeps one persistent look for each catalog number', () => {
    for (let number = 1; number <= 100; number++) {
      const look = wildHorseLook(number);
      expect(wildHorseLook(number)).toBe(look);
      expect(look.catalog?.pattern).toBeGreaterThanOrEqual(0);
      expect(look.catalog?.face).toBeGreaterThanOrEqual(0);
      expect(look.width * look.height * look.length * look.size).toBeGreaterThan(0);
    }
    expect(horseName(100)).toBe('Golden Akhal-Teke');
  });

  it('distinguishes miniature and giant horses and reuses visuals for math horses', () => {
    expect(wildHorseLook(77).size).toBeLessThan(wildHorseLook(1).size);
    expect(wildHorseLook(88).size).toBeGreaterThan(wildHorseLook(1).size);
    expect(wildHorseLook(0)).toBe(wildHorseLook(1));
    expect(wildHorseLook(144)).toBe(wildHorseLook(44));
    expect(horseName(144)).toBe('Horse 144');
  });
});
