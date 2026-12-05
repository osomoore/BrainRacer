import { afterEach, describe, expect, it, vi } from 'vitest';
import { GARDEN } from '../../src/config/gardenConfig';
import { createGarden, type GardenState } from './rules';
import { deleteGarden, GARDEN_PLAYERS_KEY, readGarden, readGardenDeletedAt, readGardenEditTime, validGardenRecord, writeGarden } from './storage';
import rawQuestions from '../../src/data/jbq.json';
import bundledLayout from './default-layout-cclcmqrw-2.json';
import type { GardenQuestion } from './questions';
import type { PlannerLayout } from './world';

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
  it('ignores the previous player key so rollout starts every profile fresh', () => {
    setup();
    values.set('jbq.garden.players.v1', JSON.stringify({ p1: { updatedAt: 1, state: changedGarden() } }));
    expect(GARDEN_PLAYERS_KEY).toBe('jbq.garden.players.v2');
    expect(readGarden('p1')).toBeUndefined();
  });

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

  it('deletes only the selected garden, keeps a sync tombstone, and allows a newer garden to be recreated', () => {
    setup();
    writeGarden('p1', changedGarden()); writeGarden('p2', changedGarden());
    const deletedAt = deleteGarden('p1');
    expect(deletedAt).toBeTypeOf('number');
    expect(readGarden('p1')).toBeUndefined();
    expect(readGarden('p2')).toBeDefined();
    expect(readGardenDeletedAt('p1')).toBe(deletedAt);
    expect(writeGarden('p1', changedGarden())).toBe(true);
    expect(readGarden('p1')).toBeDefined();
    expect(readGardenDeletedAt('p1')).toBeUndefined();
    expect(JSON.parse(values.get(GARDEN_PLAYERS_KEY)!).p1).toHaveProperty('updatedAt');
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

  it('loads legacy path data along with the Phaser edition and regional layout', () => {
    setup();
    const state = changedGarden();
    state.edition = 'phaser';
    state.worldLayout = 'regional';
    state.paths = ['0,0|1,0'];
    state.closedPaths = ['1,0|2,0'];
    expect(writeGarden('p1',state)).toBe(true);
    expect(readGarden('p1')).toEqual(state);
  });

  it('round-trips seed readiness and distinct attempts in the compact save', () => {
    setup();
    const state = changedGarden();
    const plant = state.plants[1];
    plant.state = 'wilting';
    plant.wiltedFrom = 'mature';
    plant.matureCareCount = GARDEN.matureWateringsForSeed;
    plant.seedReady = true;
    state.progress[1] = { retryAttempts: [2, 3], lastHarvestDay: 0, quoteIndex: 4 };
    expect(writeGarden('p1', state)).toBe(true);
    expect(readGarden('p1')).toEqual(state);
  });

  it('accepts a garden carrying an island layout, which Family sync validates in its dense form', () => {
    setup();
    const state = changedGarden();
    state.edition = 'phaser';
    expect(writeGarden('p1', state, bundledLayout as unknown as PlannerLayout)).toBe(true);
    // Sync reads the save back as a dense state with its layout attached and validates that,
    // so the budget has to be measured on the packed record or the whole profile stops syncing.
    const dense = readGarden('p1')!;
    expect((dense as GardenState & { plannerLayout?: PlannerLayout }).plannerLayout).toBeDefined();
    expect(new TextEncoder().encode(JSON.stringify(dense)).length).toBeGreaterThan(128 * 1024);
    expect(validGardenRecord(dense)).toBe(true);
    expect(validGardenRecord(JSON.parse(values.get(GARDEN_PLAYERS_KEY)!).p1.state)).toBe(true);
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
