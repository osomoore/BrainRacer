import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGarden, type GardenState } from './rules';
import { GARDEN_PLAYERS_KEY, importLegacyGarden, readGarden, readGardenEditTime, writeGarden } from './storage';
import rawQuestions from '../../src/data/jbq.json';
import type { GardenQuestion } from './questions';

const questions = rawQuestions as GardenQuestion[];
let values: Map<string, string>;
function setup() {
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
}
afterEach(() => vi.unstubAllGlobals());

function changedGarden(): GardenState {
  const state = createGarden(51, '2026-12-02', [10, 20, 30], questions);
  state.position = '4,-2';
  state.plants[1].state = 'seedling';
  state.plants[1].plantedDay = 0;
  state.unlocked.push('beginnings');
  return state;
}

describe('Garden profile storage', () => {
  it('stores a compact independent save per profile and validates it on read', () => {
    setup();
    const state = changedGarden();
    expect(writeGarden('p1', state)).toBe(true);
    const raw = values.get(GARDEN_PLAYERS_KEY)!;
    expect(raw.length).toBeLessThan(10_000);
    expect(readGarden('p1')).toEqual(state);
    expect(readGarden('p2')).toBeUndefined();
    expect(readGardenEditTime('p1')).toBeTypeOf('number');
    values.set(GARDEN_PLAYERS_KEY, JSON.stringify({ p1: { updatedAt: -1, state: {} } }));
    expect(readGarden('p1')).toBeUndefined();
  });

  it('keeps even a fully customized garden within the compact storage budget and advances edit time', () => {
    setup();
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
    const state = changedGarden();
    for (const plant of Object.values(state.plants)) {
      plant.state = 'mature'; plant.kind = { variety: 'native-1', color: 0x55aa33 };
      plant.plantedDay = 3; plant.lastCareDay = 4; plant.matureCareCount = 1; plant.youngCareCount = 2;
    }
    expect(writeGarden('p1', state)).toBe(true);
    const entry = JSON.parse(values.get(GARDEN_PLAYERS_KEY)!);
    expect(values.get(GARDEN_PLAYERS_KEY)!.length).toBeLessThan(32 * 1024);
    const firstTime = entry.p1.updatedAt;
    expect(writeGarden('p1', state)).toBe(true);
    expect(readGardenEditTime('p1')).toBe(firstTime);
    state.position = '5,-2';
    expect(writeGarden('p1', state)).toBe(true);
    expect(readGardenEditTime('p1')).toBe(firstTime + 1);
    vi.useRealTimers();
  });

  it('claims the legacy singleton only for an empty destination and after a verified write', () => {
    setup();
    const state = changedGarden();
    values.set('hub.jbqGarden.v1', JSON.stringify(state));
    expect(importLegacyGarden('p1')).toEqual(state);
    expect(values.has('hub.jbqGarden.v1')).toBe(false);
    expect(importLegacyGarden('p2')).toBeUndefined();
    expect(readGarden('p1')).toEqual(state);
  });

  it('keeps the legacy save when the destination write cannot be verified', () => {
    setup();
    const state = changedGarden();
    values.set('hub.jbqGarden.v1', JSON.stringify(state));
    const storage = globalThis.localStorage;
    vi.stubGlobal('localStorage', { ...storage, setItem: () => { throw new Error('quota'); } });
    expect(importLegacyGarden('p1')).toBeUndefined();
    expect(values.has('hub.jbqGarden.v1')).toBe(true);
  });

  it('returns no garden for hostile tuple data instead of throwing', () => {
    setup();
    values.set(GARDEN_PLAYERS_KEY, JSON.stringify({ p1: { updatedAt: 1, state: { v: 2, seed: 1, day: 0,
      realDate: '2026-12-02', enabled: [10], position: '0,0', unlocked: [], paths: [], decorations: {},
      kinds: [], plants: [[1, 99, 0, 0, 0, 0, 0, -1]], progress: [], seeds: [] } } }));
    expect(() => readGarden('p1')).not.toThrow();
    expect(readGarden('p1')).toBeUndefined();
  });
});
