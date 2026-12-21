import { beforeEach, describe, expect, it } from 'vitest';
import { hasCaughtNumber } from './progression';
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
  it('migrates an existing legacy score into lifetime score without minting wallet coins', () => {
    globalThis.localStorage.setItem(key, JSON.stringify({ p1: 17 }));
    expect(loadTownProgress('p1')).toMatchObject({ score: 17, points: 0, stable: [], mountId: null });
    globalThis.localStorage.setItem(key, JSON.stringify({ p1: 99 }));
    expect(loadTownProgress('p1').points).toBe(0);
  });
  it('remembers first catches per profile before deposit and recognizes legacy stable catches', () => {
    expect(hasCaughtNumber(loadTownProgress('p1'), 1)).toBe(false);
    updateTownProgress('p1', { type: 'recordCatch', number: 1 });
    updateTownProgress('p1', { type: 'recordCatch', number: 1 });
    expect(loadTownProgress('p1').caughtNumbers).toEqual([1]);
    expect(hasCaughtNumber(loadTownProgress('p2'), 1)).toBe(false);
    updateTownProgress('p1', { type: 'deposit', points: 0, horses: [{ number: 23, lookId: 1, seed: 10 }] });
    expect(hasCaughtNumber(loadTownProgress('p1'), 23)).toBe(true);
  });
  it('persists the wallet and automatically banked stable capture in one profile record', () => {
    updateTownProgress('p2', { type: 'deposit', points: 3, horses: [{ number: 4, lookId: 1, seed: 10 }] });
    expect(loadTownProgress('p2')).toMatchObject({ score: 3, points: 0, stable: [{ id: 'mount-1', number: 4 }], pending: [] });
    expect(JSON.parse(globalThis.localStorage.getItem(townKey) ?? '{}').p2.points).toBe(0);
  });
  it('resolves legacy catalog pending catches during migration and preserves out-of-range catches', () => {
    const base = { id: 'mount-4', number: 21, lookId: 9, seed: 14, stats: { speed: 9, acceleration: 8, turning: 8, stamina: 9 }, maxStats: { speed: 12, acceleration: 12, turning: 12, stamina: 12 }, training: 2, trainingDistance: 1400 };
    const legacy = { ...base, id: 'mount-5' };
    const overflow = { ...base, id: 'mount-6', number: 144 };
    globalThis.localStorage.setItem(townKey, JSON.stringify({ p4: { score: 44, points: 12, stable: [base], mountId: 'mount-4', gear: { 'trail-saddle': 2 }, equipped: { saddle: 'trail-saddle' }, pending: [[legacy, { ...legacy, id: 'mount-7' }, overflow]], nextId: 8 } }));
    const migrated = loadTownProgress('p4');
    expect(migrated).toMatchObject({ score: 44, points: 18, stable: [{ id: 'mount-4' }], pending: [[{ id: 'mount-6', number: 144 }]], mountId: 'mount-4', gear: { 'trail-saddle': 2 } });
    expect(loadTownProgress('p4')).toEqual(migrated);
    expect(updateTownProgress('p4', { type: 'buy', id: 'blue-blanket' }).points).toBe(16);
    expect(loadTownProgress('p4').points).toBe(16);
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
