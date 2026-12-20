import { describe, expect, it } from 'vitest';
import { nextAutoRiderName } from './autoRiderName';

describe('nextAutoRiderName', () => {
  it('uses legal alphabetic suffixes and skips existing names', () => {
    expect(nextAutoRiderName([])).toBe('Rider A');
    expect(nextAutoRiderName(['Rider A'])).toBe('Rider B');
    expect(nextAutoRiderName(Array.from({ length: 26 }, (_, i) => `Rider ${String.fromCharCode(65 + i)}`))).toBe('Rider AA');
    expect(nextAutoRiderName(['Rider A', 'Rider C'])).toBe('Rider B');
  });
});
