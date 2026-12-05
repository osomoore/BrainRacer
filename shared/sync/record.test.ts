import { describe, expect, it } from 'vitest';
import { createGarden } from '../../apps/garden/rules';
import rawQuestions from '../../src/data/jbq.json';
import type { GardenQuestion } from '../../apps/garden/questions';
import { mergeProfile, readRevision } from './record';
import { packGardenRecord } from '../../apps/garden/storage';
import type { ProfileRecord } from './record';

const questions = rawQuestions as GardenQuestion[];
const profile = { id: 'p1', name: 'Robin', createdAt: 1 };
const record = (updatedAt: number, gardenUpdatedAt: number, position: string): ProfileRecord => {
  const garden = createGarden(1, '2026-12-02', [10, 20, 30], questions);
  garden.position = position;
  return { schema: 1, profile, racer: {}, workshop: null, updatedAt, gardenUpdatedAt, garden };
};

describe('Garden sync merge', () => {
  it('selects the Garden save by its own edit time and reapplies the same result stably', () => {
    const local = record(100, 20, '1,0');
    const remote = record(5, 21, '2,0');
    const merged = mergeProfile({ deleted: false, data: local }, { deleted: false, data: remote });
    expect(merged).toMatchObject({ deleted: false, data: { gardenUpdatedAt: 21, garden: { position: '2,0' } } });
    expect(mergeProfile(merged, { deleted: false, data: remote })).toEqual(merged);
  });

  it('accepts compact Garden wire data and rejects malformed Garden metadata', () => {
    const data = record(10, 12, '3,0');
    const wire = { ...data, garden: packGardenRecord(data.garden!) };
    expect(readRevision({ id: 'p1', rev: 1, updatedAt: 10, data: wire })?.value).toMatchObject({
      deleted: false, data: { gardenUpdatedAt: 12, garden: { position: '3,0' } },
    });
    expect(readRevision({ id: 'p1', rev: 1, updatedAt: 10, data: { ...wire, gardenUpdatedAt: undefined } })).toBeUndefined();
  });

  it('lets a Garden removal beat an older linked save and a later recreation beat the removal', () => {
    const old = record(10, 12, '3,0');
    const removed: ProfileRecord = { schema: 1, profile, racer: {}, workshop: null, updatedAt: 20, gardenDeletedAt: 13 };
    const merged = mergeProfile({ deleted: false, data: old }, { deleted: false, data: removed });
    expect(merged).toMatchObject({ deleted: false, data: { gardenDeletedAt: 13 } });
    if (merged.deleted) throw new Error('expected profile');
    expect(merged.data.garden).toBeUndefined();
    const recreated: ProfileRecord = { ...record(21, 14, '4,0') };
    const next = mergeProfile({ deleted: false, data: removed }, { deleted: false, data: recreated });
    expect(next).toMatchObject({ deleted: false, data: { gardenUpdatedAt: 14, garden: { position: '4,0' } } });
    if (next.deleted) throw new Error('expected profile');
    expect(next.data.gardenDeletedAt).toBeUndefined();
  });
});
