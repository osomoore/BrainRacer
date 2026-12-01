import { describe, expect, it } from 'vitest';
import { cosmeticsEarned, extraVehiclesEarned, rewardProgress, starsForTrack } from './rewards';

describe('rewards', () => {
  it('one star per first-try gate, no star floor', () => {
    expect(starsForTrack(0, 5, 'starting').total).toBe(0);
    expect(starsForTrack(3, 5, 'mid').total).toBe(3);
    expect(starsForTrack(9, 5, 'advanced').total).toBe(5);
  });
  it('perfect bonus: mid +1, freestyle +3, others none', () => {
    expect(starsForTrack(5, 5, 'mid')).toEqual({ base: 5, bonus: 1, total: 6 });
    expect(starsForTrack(4, 5, 'mid').bonus).toBe(0);
    expect(starsForTrack(4, 4, 'freestyle')).toEqual({ base: 4, bonus: 3, total: 7 });
    expect(starsForTrack(5, 5, 'starting').bonus).toBe(0);
    expect(starsForTrack(5, 5, 'advanced').bonus).toBe(0);
  });
  it('thresholds every 10 and 50', () => {
    expect([0, 9, 10, 19, 20, 100].map(cosmeticsEarned)).toEqual([0, 0, 1, 1, 2, 10]);
    expect([0, 49, 50, 99, 100].map(extraVehiclesEarned)).toEqual([0, 0, 1, 1, 2]);
  });
  it('progress', () => {
    expect(rewardProgress(0)).toEqual({ inTrack: 0, size: 10, toCosmetic: 10, toVehicle: 50 });
    expect(rewardProgress(47)).toEqual({ inTrack: 7, size: 10, toCosmetic: 3, toVehicle: 3 });
    expect(rewardProgress(50).inTrack).toBe(0);
  });
});
