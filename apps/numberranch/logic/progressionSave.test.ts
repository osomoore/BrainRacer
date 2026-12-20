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
  it('persists wallet and pending queue in one profile record', () => {
    updateTownProgress('p2', { type: 'deposit', points: 3, horses: [{ number: 4, lookId: 1, seed: 10 }] });
    expect(loadTownProgress('p2')).toMatchObject({ score: 3, points: 3, pending: [[{ id: 'mount-1', number: 4 }]] });
    expect(JSON.parse(globalThis.localStorage.getItem(townKey) ?? '{}').p2.points).toBe(3);
  });
});
