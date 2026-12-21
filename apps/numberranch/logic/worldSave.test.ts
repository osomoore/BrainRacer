import { beforeEach, describe, expect, it } from 'vitest';

import { loadWorldProgress, resolveWorldSeed, saveWorldProgress } from './worldSave';
import { emptyHerdLedger } from './habitatHerd';
import { removeShared, writeShared } from '../../../shared/storage';

describe('Number Ranch world save', () => {
  beforeEach(() => {
    for (const key of ['numberranch.worldIdentity.v1', 'numberranch.pasture.v1',
      'numberranch.worldProgress.v1.g1.p1.77', 'numberranch.worldProgress.v1.g1.p1.78',
      'numberranch.worldProgress.v1.g1.p2.77']) removeShared(key);
  });

  it('uses requested seed first and persists it per profile, including zero', () => {
    expect(resolveWorldSeed('p1', 0, 31)).toBe(0);
    expect(resolveWorldSeed('p1', undefined, 31)).toBe(0);
    expect(resolveWorldSeed('p2', undefined, 31)).toBe(31);
  });

  it('uses legacy setting once, then keeps profile identity ahead of later legacy values', () => {
    expect(resolveWorldSeed('p1', undefined, 42)).toBe(42);
    expect(resolveWorldSeed('p1', undefined, 43)).toBe(42);
  });

  it('can recover malformed identity data without affecting another profile', () => {
    writeShared('numberranch.worldIdentity.v1', ['bad']);
    expect(resolveWorldSeed('p1', undefined, 51)).toBe(51);
    expect(resolveWorldSeed('p2', undefined, 52)).toBe(52);
  });

  it('saves checkpoint and herd by profile and seed', () => {
    const progress = {
      checkpoint: 'canyonlands' as const,
      herd: { elapsed: 12340, slots: { 'herd-1': { generation: 3, readyAt: 12345 } } },
    };
    saveWorldProgress('p1', 77, progress);
    expect(loadWorldProgress('p1', 77)).toEqual(progress);
    expect(loadWorldProgress('p1', 78)).toEqual({ checkpoint: 'scrubland', herd: { elapsed: 0, slots: {} } });
    expect(loadWorldProgress('p2', 77)).toEqual({ checkpoint: 'scrubland', herd: { elapsed: 0, slots: {} } });
  });

  it('stores the last entered generated region as a compact checkpoint', () => {
    const progress = { checkpoint: 'region:-4:3' as const, herd: emptyHerdLedger() };
    saveWorldProgress('p1', 77, progress);
    expect(loadWorldProgress('p1', 77)).toEqual(progress);
    expect(JSON.stringify(progress)).toBe('{"checkpoint":"region:-4:3","herd":{"elapsed":0,"slots":{}}}');
  });

  it('returns safe defaults for malformed progress records', () => {
    writeShared('numberranch.worldProgress.v1.g1.p1.77', { checkpoint: 'wat', herd: [] });
    expect(loadWorldProgress('p1', 77)).toEqual({ checkpoint: 'scrubland', herd: { elapsed: 0, slots: {} } });
  });
});
