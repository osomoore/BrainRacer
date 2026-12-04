import { afterEach, describe, expect, it, vi } from 'vitest';
import rawQuestions from '../../src/data/jbq.json';
import bundledGardenLayout from './default-layout-cclcmqrw-2.json';
import { JBQ_SCHEDULE } from '../../src/data/jbqSchedule';
import { createGarden, type GardenState } from './rules';
import { GARDEN_PLAYERS_KEY, prepareGardenImport, readGarden, readGardenLayout, writeGarden } from './storage';
import { findGardenRoute, gardenWorldFromLayout, parseGardenLayout, type GardenQuestion, type ScheduleInput } from './world';

const questions = rawQuestions as GardenQuestion[];
const schedule = JBQ_SCHEDULE as ScheduleInput[];
type PlannerLayout = {
  format: string;
  seed: string;
  settings: Record<string, unknown>;
  effectiveSeed: number;
  stats: { questions: number; plazas: number; home: number; water: number; lakes: number; inlets: number; land: number };
  cells: Array<Record<string, unknown> & { q: number; r: number; type: string }>;
};

// Reuse the real topic partitions and question roster to make a planner-shaped,
// contiguous fixture without depending on the planner page's DOM-based engine.
function plannerFixture(): PlannerLayout {
  const byRegion = new Map<string, GardenQuestion[]>();
  for (const question of questions) {
    const group = byRegion.get(question.region) ?? [];
    group.push(question);
    byRegion.set(question.region, group);
  }
  const cells: PlannerLayout['cells'] = [];
  let row = 0;
  for (const [region, group] of byRegion) {
    group.forEach((question, index) => cells.push({ q: 20 + index, r: 20 + row * 3, type: 'question', region, questionId: question.id, points: question.points }));
    cells.push({ q: 20 + group.length, r: 20 + row * 3, type: 'plaza', region });
    row++;
  }
  const home = [{q:0,r:0},{q:1,r:0},{q:1,r:-1},{q:0,r:-1},{q:-1,r:0},{q:-1,r:1},{q:0,r:1}];
  for (const [index, tile] of home.entries()) cells.push({ ...tile, type: 'home', ...(index === 0 ? { homeCenter: true } : {}) });
  const waterRing = [{q:2,r:0},{q:2,r:-1},{q:1,r:-2},{q:-1,r:-1},{q:-2,r:1},{q:-1,r:2}];
  const inletRing = [{q:3,r:0},{q:3,r:-1},{q:2,r:-2},{q:0,r:-2},{q:-2,r:0},{q:-3,r:2}];
  for (let index = 0; index < 12; index++) {
    const position = index < 6 ? waterRing[index] : inletRing[index - 6];
    cells.push({ ...position, type: index < 6 ? 'lake' : 'inlet' });
  }
  return {
    format: 'jbq-garden-island-v1', seed: 'test-island', effectiveSeed: 41,
    settings: { seed: 'test-island', aspect: 1.15, coast: .5, lakes: 1, inlets: 1, seams: .5, connect: false },
    stats: { questions: 576, plazas: 30, home: 7, water: 12, lakes: 1, inlets: 1, land: 613 },
    cells,
  };
}

let values: Map<string, string>;
function stubStorage() {
  values = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
}
afterEach(() => vi.unstubAllGlobals());

function progressedGarden(): GardenState {
  const state = createGarden(77, '2026-12-02', [10, 20, 30], questions);
  const flower = state.plants[questions[0].id];
  Object.assign(flower, { state: 'seedling', kind: { variety: 'tulip', color: 0x456789 }, plantedDay: 2, lastCareDay: 5, matureCareCount: 1, youngCareCount: 3 });
  const wilting = state.plants[questions[1].id];
  Object.assign(wilting, { state: 'wilting', wiltedFrom: 'mature', seedReady: true, kind: { variety: 'oak', color: 0x336633 }, plantedDay: 1, lastCareDay: 4, matureCareCount: 2, youngCareCount: 6 });
  state.progress[questions[0].id] = { retryAttempts: [questions[2].id], lastActionDay: 5, quoteIndex: 4 };
  state.progress[questions[1].id] = { quoteIndex: 2 };
  state.seeds = [{ points: 10, kind: { variety: 'daisy', color: 0xffee44 }, count: 2 }];
  state.day = 8;
  state.position = '4,-2';
  state.paths = ['old-path'];
  state.closedPaths = ['old-closed-path'];
  state.decorations = { '3,1': 'bench' };
  state.unlocked = ['beginnings', 'the_judges_saul_and_david'];
  return state;
}

describe('garden planner layout import', () => {
  it('keeps the bundled default layout valid for the current JBQ question set', () => {
    const parsed = parseGardenLayout(JSON.stringify(bundledGardenLayout), questions);
    const world = gardenWorldFromLayout(parsed, { seed: 77, questions, schedule, date: new Date('2026-11-01T12:00:00Z') });
    expect(parsed.cells.filter(cell => cell.type === 'question')).toHaveLength(576);
    expect(world.tiles).toHaveLength(613);
    expect(new Set(world.tiles.map(tile => tile.kind))).toEqual(new Set(['question', 'decoration', 'house']));
    expect(world.tiles.filter(tile => tile.kind === 'question')).toHaveLength(576);
    expect(world.tiles.filter(tile => tile.kind === 'decoration')).toHaveLength(30);
    expect(world.tiles.filter(tile => tile.kind === 'house')).toHaveLength(7);
    expect(world.tiles.some(tile => tile.kind === 'land')).toBe(false);
    expect(world.waterCells).toHaveLength(46);
  });

  it('parses and converts a planner layout into question, plaza, home, water tiles', () => {
    const fixture = plannerFixture();
    const parsed = parseGardenLayout(JSON.stringify(fixture), questions);
    const world = gardenWorldFromLayout(parsed, { seed: 77, questions, schedule, date: new Date('2026-11-01T12:00:00Z') });
    expect(world.tiles.filter(tile => tile.kind === 'question')).toHaveLength(576);
    expect(world.tiles.filter(tile => tile.kind === 'decoration')).toHaveLength(30);
    expect(world.tiles.filter(tile => tile.kind === 'house')).toHaveLength(7);
    expect(world.tiles.some(tile => (tile.kind as string) === 'land')).toBe(false);
    expect(new Set(world.tiles.map(tile => `${tile.q},${tile.r}`)).size).toBe(world.tiles.length);
    expect(new Set(world.tiles.filter(tile => tile.question).map(tile => tile.question!.id)).size).toBe(576);
    expect(world.edges.length).toBeGreaterThan(0);
    expect(world.waterCells).toHaveLength(12);
    expect(world.waterCells!.filter(cell => cell.type === 'lake')).toHaveLength(6);
    expect(world.waterCells!.filter(cell => cell.type === 'inlet')).toHaveLength(6);
    const waterKeys = new Set(world.waterCells!.map(cell => `${cell.q},${cell.r}`));
    const touchingWater = world.edges.filter(edge => waterKeys.has(edge.a) || waterKeys.has(edge.b));
    expect(touchingWater.length).toBeGreaterThan(0);
    expect(touchingWater.every(edge => edge.water && !edge.bridge)).toBe(true);
    expect(world.edges.filter(edge => edge.water).every(edge => !edge.bridge)).toBe(true);
    expect(findGardenRoute(world, world.origin, world.waterCells![0])).toBeNull();
    expect(world.origin).toEqual({ q: 0, r: 0 });
  });

  it('blocks an unbridged water edge and permits a bridge between land tiles', () => {
    const a = { q: 0, r: 0, kind: 'house' as const, territory: 0 as const };
    const b = { q: 1, r: 0, kind: 'house' as const, territory: 0 as const };
    const edge = { a: '0,0', b: '1,0', water: true, bridge: false, stream: false };
    const world = { tiles: [a, b], edges: [edge], origin: a, newQuestionIds: [] };
    expect(findGardenRoute(world, a, b, () => true)).toBeNull();
    edge.bridge = true;
    expect(findGardenRoute(world, a, b)?.at(-1)).toMatchObject({ q: 1, r: 0, bridge: true });
  });

  it('refuses malformed planner files before any saved profile is changed', () => {
    stubStorage();
    const prior = progressedGarden();
    expect(writeGarden('p1', prior)).toBe(true);
    const priorRaw = values.get(GARDEN_PLAYERS_KEY);
    const fixture = plannerFixture();
    const questionCells = fixture.cells.map((cell, index) => cell.type === 'question' ? index : -1).filter(index => index >= 0);
    const invalid = [
      { ...fixture, format: 'other-format' },
      { ...fixture, cells: fixture.cells.slice(1) },
      { ...fixture, cells: [...fixture.cells, fixture.cells[0]] },
      { ...fixture, cells: fixture.cells.map((cell, index) => index === questionCells[1] ? { ...cell, questionId: fixture.cells[questionCells[0]].questionId } : cell) },
    ];
    for (const file of invalid) {
      expect(() => prepareGardenImport(prior, JSON.stringify(file))).toThrow();
      expect(values.get(GARDEN_PLAYERS_KEY)).toBe(priorRaw);
      expect(readGarden('p1')).toEqual(prior);
    }
  });

  it('keeps per-question plant and quiz progress, clears layout-keyed state, and persists only to the selected profile', () => {
    stubStorage();
    const state = progressedGarden();
    const otherProfile = createGarden(5, '2026-12-02', [10], questions);
    expect(writeGarden('p1', state)).toBe(true);
    expect(writeGarden('p2', otherProfile)).toBe(true);
    const source = readGarden('p1')!;
    const oldPlants = structuredClone(source.plants);
    const oldProgress = structuredClone(source.progress);
    const file = JSON.stringify(plannerFixture());
    const prepared = prepareGardenImport(source, file);
    expect(prepared).toBeTruthy();
    expect(prepared!.dropped).toBe(0);
    const next = prepared!.state;
    for (const question of questions) {
      expect(next.plants[question.id]).toEqual(oldPlants[question.id]);
      expect(next.progress[question.id]).toEqual(oldProgress[question.id]);
    }
    expect(next.plants[questions[0].id]).toMatchObject({ state: 'seedling', kind: { variety: 'tulip', color: 0x456789 }, plantedDay: 2, lastCareDay: 5, matureCareCount: 1, youngCareCount: 3 });
    expect(next.plants[questions[1].id]).toMatchObject({ state: 'wilting', wiltedFrom: 'mature', seedReady: true, kind: { variety: 'oak', color: 0x336633 }, matureCareCount: 2, youngCareCount: 6 });
    expect(next.progress[questions[0].id]).toEqual({ retryAttempts: [questions[2].id], lastActionDay: 5, quoteIndex: 4 });
    expect(next.progress[questions[1].id]).toEqual({ quoteIndex: 2 });
    expect(next.day).toBe(source.day);
    expect(next.position).toBe('0,0');
    expect(next.paths).toEqual([]);
    expect(next.closedPaths ?? []).toEqual([]);
    expect(next.decorations).toEqual({});
    expect(next.unlocked).toEqual(source.unlocked);
    expect(writeGarden('p1', next, prepared!.layout)).toBe(true);
    const stored = readGarden('p1')!;
    const { closedPaths: _closedPaths, ...expectedStored } = next;
    expect(stored).toMatchObject(expectedStored);
    expect(stored.closedPaths ?? []).toEqual([]);
    expect(readGardenLayout('p1')).toEqual(prepared!.layout);
    expect(readGarden('p2')).toEqual(otherProfile);
  });
});
