import { beforeEach, describe, expect, it } from 'vitest';
import { loadTownProgress, updateTownProgress } from './progressionSave';

const key = 'hub.numberranch.scores.v1';
const townKey = 'hub.numberranch.town.v1';
describe('town persistence', () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); }, clear: () => data.clear(), key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size; } } as Storage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  });
  it('migrates an existing legacy score into lifetime score and wallet once', () => {
    globalThis.localStorage.setItem(key, JSON.stringify({ p1: 17 }));
    expect(loadTownProgress('p1')).toMatchObject({ score: 17, points: 17, stable: [], mountId: null });
    globalThis.localStorage.setItem(key, JSON.stringify({ p1: 99 }));
    expect(loadTownProgress('p1').points).toBe(17);
  });
  it('persists the wallet and automatically banked stable capture in one profile record', () => {
    updateTownProgress('p2', { type: 'deposit', points: 3, horses: [{ number: 4, lookId: 1, seed: 10 }] });
    expect(loadTownProgress('p2')).toMatchObject({ score: 3, points: 0, stable: [{ id: 'mount-1', number: 4 }], pending: [] });
    expect(JSON.parse(globalThis.localStorage.getItem(townKey) ?? '{}').p2.points).toBe(0);
  });
  it('leaves legacy wallet, gear and credits intact and resolves a pending duplicate once', () => {
    const base = { id: 'mount-4', number: 21, lookId: 9, seed: 14, stats: { speed: 9, acceleration: 8, turning: 8, stamina: 9 }, maxStats: { speed: 12, acceleration: 12, turning: 12, stamina: 12 }, training: 2, trainingDistance: 1400 };
    globalThis.localStorage.setItem(townKey, JSON.stringify({ p4: { score: 44, points: 12, stable: [base], mountId: 'mount-4', gear: { 'trail-saddle': 2 }, equipped: { saddle: 'trail-saddle' }, pending: [[{ ...base, id: 'mount-5' }]], nextId: 6 } }));
    const resolved = updateTownProgress('p4', { type: 'keep', id: 'mount-5' });
    expect(resolved).toMatchObject({ score: 44, points: 15, stable: [{ id: 'mount-4' }], pending: [], mountId: 'mount-4', gear: { 'trail-saddle': 2 } });
    expect(updateTownProgress('p4', { type: 'keep', id: 'mount-5' })).toEqual(resolved);
  });
  it('migrates saved mounts once without changing profile progress or queued legacy catches', () => {
    const oldMount = { id: 'mount-4', number: 21, lookId: 9, seed: 14, stats: { speed: 9, acceleration: 8, turning: 8, stamina: 9 }, maxStats: { speed: 12, acceleration: 12, turning: 12, stamina: 12 }, training: 2, trainingDistance: 1400 };
    globalThis.localStorage.setItem(townKey, JSON.stringify({ p3: { score: 44, points: 12, stable: [oldMount], mountId: 'mount-4', gear: { 'trail-saddle': 2 }, equipped: { saddle: 'trail-saddle' }, pending: [[{ ...oldMount, id: 'mount-5', number: 144 }]], nextId: 6 } }));
    const migrated = loadTownProgress('p3');
    expect(migrated).toMatchObject({ score: 44, points: 12, mountId: 'mount-4', gear: { 'trail-saddle': 2 }, pending: [[{ id: 'mount-5', number: 144 }]], nextId: 6 });
    expect(migrated.stable[0].bonuses?.speed).toBeLessThanOrEqual(3);
    const afterFirst = JSON.stringify(migrated);
    expect(loadTownProgress('p3')).toEqual(JSON.parse(afterFirst));
  });
});
