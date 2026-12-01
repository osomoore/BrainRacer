import { describe, expect, it } from 'vitest';
import { rewardRows } from './rewards';

describe('rewardRows', () => {
  it('fills yellow per star and red per 10 stars, resetting at a car', () => {
    const at = (n: number): [number, number] => { const r = rewardRows(n); return [r.yellow, r.red]; };
    expect(at(0)).toEqual([0, 0]);
    expect(at(9)).toEqual([9, 0]);
    expect(at(10)).toEqual([0, 1]);
    expect(at(49)).toEqual([9, 4]);
    expect(at(50)).toEqual([0, 0]);
    expect(at(57)).toEqual([7, 0]);
    expect(rewardRows(0).yellowSlots).toBe(10);
    expect(rewardRows(0).redSlots).toBe(5);
  });
});
