import { gardenEdition, gardenEditionQuestions, isGardenEditionId } from './editions';
import { createGarden, loadGarden, type GardenState } from './rules';
import { notifyProfileChanged } from '../../shared/sync/changes';
import { parseGardenLayout, type PlannerLayout } from './world';

/** Per-profile Garden saves. Values are sparse against generated defaults. */
export const GARDEN_PLAYERS_KEY = 'jbq.garden.players.v2';
// Older v2 saves use this marker for plants that finished the former two-watering cycle.
const SEEDS_READY = 100_000_000;
const LEGACY_SEED_READY_WATERINGS = 2;
const MAX_GARDEN_BYTES = 128 * 1024;
const questionsFor = (id: unknown) => gardenEditionQuestions(gardenEdition(id));
type Saved = { updatedAt: number; state: unknown };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const safeGet = (key: string): string | null => { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } };
function readMap(): Record<string, unknown> {
  try { const parsed: unknown = JSON.parse(safeGet(GARDEN_PLAYERS_KEY) ?? '{}'); return object(parsed) ? parsed : {}; }
  catch { return {}; }
}

function sparse(state: GardenState): unknown {
  const questions = questionsFor(state.questionSet);
  const base = createGarden(state.seed, state.realDate, state.enabled, questions, state.questionSet);
  const kindIds = new Map<string, number>();
  const kinds: Array<[string, number]> = [];
  const kindId = (kind: { variety: string; color: number }) => {
    const key = `${kind.variety}\u0000${kind.color}`;
    let id = kindIds.get(key);
    if (id === undefined) { id = kinds.length; kindIds.set(key, id); kinds.push([kind.variety, kind.color]); }
    return id;
  };
  const states = ['wild', 'seedling', 'young', 'wilting', 'mature'];
  const plants: unknown[][] = [];
  for (const [id, plant] of Object.entries(state.plants)) {
    if (JSON.stringify(plant) !== JSON.stringify(base.plants[Number(id)])) {
      plants.push([Number(id), states.indexOf(plant.state), kindId(plant.kind), plant.plantedDay, plant.lastCareDay,
        plant.seedReady ? SEEDS_READY : plant.matureCareCount, plant.youngCareCount, plant.wiltedFrom ? states.indexOf(plant.wiltedFrom) : -1]);
    }
  }
  const progress: unknown[][] = [];
  // Keep the old progress tuple shape so an older linked client can still read this save.
  const harvestDays: [number, number][] = [];
  for (const [id, p] of Object.entries(state.progress)) {
    if (p.lastHarvestDay !== undefined) harvestDays.push([Number(id), p.lastHarvestDay]);
    if (JSON.stringify(p) !== JSON.stringify(base.progress[Number(id)])) {
      progress.push([Number(id), p.retryAttempts ? 1 : 0, p.retryAttempts ?? [], p.lastActionDay ?? -1, p.quoteIndex]);
    }
  }
  const seeds = state.seeds.map(s => [s.points, kindId(s.kind), s.count]);
  const layout = (state as GardenState & { plannerLayout?: PlannerLayout }).plannerLayout;
  return { v: 2, ...(state.questionSet ? { questionSet: state.questionSet } : {}), ...(layout ? { plannerLayout: layout } : {}), ...(state.edition ? { edition: state.edition } : {}),
    ...(state.worldLayout ? { worldLayout: state.worldLayout } : {}), seed: state.seed, day: state.day, realDate: state.realDate, enabled: state.enabled,
    position: state.position, kinds, plants, seeds, unlocked: state.unlocked,
    decorations: state.decorations, paths: state.paths, ...(state.closedPaths?.length ? { closedPaths: state.closedPaths } : {}),
    progress, ...(harvestDays.length ? { harvestDays } : {}) };
}

function expand(value: unknown): GardenState | undefined {
  try {
    if (!object(value)) return undefined;
    const questionSet = isGardenEditionId(value.questionSet) ? value.questionSet : undefined;
    const questions = questionsFor(questionSet);
    // Dense internal snapshots are accepted for record validation.
    if (value.v === undefined) return loadGarden(value, questions);
    if (value.v !== 2 || (value.questionSet !== undefined && !questionSet)
      || !Number.isSafeInteger(value.seed) || (value.seed as number) < 0 || (value.seed as number) > 0xffffffff
      || !Number.isSafeInteger(value.day) || (value.day as number) < 0 || (value.day as number) > 100_000_000 || typeof value.realDate !== 'string'
      || !/^\d{4}-\d{2}-\d{2}$/.test(value.realDate) || !Array.isArray(value.enabled) || value.enabled.length > 3
      || !value.enabled.every(x => x === 10 || x === 20 || x === 30)
      || typeof value.position !== 'string' || value.position.length > 64
      || !Array.isArray(value.unlocked) || value.unlocked.length > 100 || !value.unlocked.every(x => typeof x === 'string' && x.length <= 80)
      || !Array.isArray(value.paths) || value.paths.length > 10_000 || !value.paths.every(x => typeof x === 'string' && x.length <= 128)
      || (value.closedPaths !== undefined && (!Array.isArray(value.closedPaths) || value.closedPaths.length > 10_000
        || !value.closedPaths.every(x => typeof x === 'string' && x.length <= 128)))
      || !object(value.decorations) || Object.keys(value.decorations).length > 1000
      || Object.entries(value.decorations).some(([k, v]) => k.length > 128 || typeof v !== 'string' || v.length > 80)
      || !Array.isArray(value.kinds) || value.kinds.length > questions.length * 3 || !Array.isArray(value.plants)
      || value.plants.length > questions.length || !Array.isArray(value.progress) || value.progress.length > questions.length
      || !Array.isArray(value.seeds) || value.seeds.length > questions.length * 2) return undefined;
    const kinds = value.kinds as unknown[];
    if (!kinds.every(k => Array.isArray(k) && k.length === 2 && typeof k[0] === 'string' && k[0].length <= 40
      && Number.isSafeInteger(k[1]) && (k[1] as number) >= 0 && (k[1] as number) <= 0xffffff)) return undefined;
    const validId = (id: unknown) => Number.isInteger(id) && questions.some(q => q.id === id);
    const kind = (id: unknown) => Number.isInteger(id) && (id as number) >= 0 && (id as number) < kinds.length
      ? { variety: (kinds[id as number] as [string, number])[0], color: (kinds[id as number] as [string, number])[1] } : undefined;
    const base = createGarden(value.seed as number, value.realDate, value.enabled as GardenState['enabled'], questions, questionSet);
    for (const row of value.plants) {
      if (!Array.isArray(row) || row.length !== 8 || !validId(row[0]) || !Number.isInteger(row[1]) || (row[1] as number) < 0 || (row[1] as number) > 4
        || !kind(row[2]) || row.slice(3, 7).some(n => !Number.isSafeInteger(n) || (n as number) < 0 || (n as number) > 100_000_000)
        || !Number.isInteger(row[7]) || ![-1, 1, 2, 4].includes(row[7] as number)) return undefined;
      const states = ['wild', 'seedling', 'young', 'wilting', 'mature'] as const;
      base.plants[row[0] as number] = { state: states[row[1] as number], kind: kind(row[2])!, plantedDay: row[3] as number,
        lastCareDay: row[4] as number, matureCareCount: row[5] === SEEDS_READY ? LEGACY_SEED_READY_WATERINGS : row[5] as number, youngCareCount: row[6] as number,
        ...(row[5] === SEEDS_READY ? { seedReady: true } : {}),
        ...((row[7] as number) >= 0 ? { wiltedFrom: states[row[7] as number] as 'seedling' | 'young' | 'mature' } : {}) };
    }
    for (const row of value.progress) {
      // In v2, 1 marks an attempt-based retry. Older timestamps tracked visits instead.
      if (!Array.isArray(row) || row.length !== 5 || !validId(row[0]) || !Number.isSafeInteger(row[1]) || (row[1] as number) < 0
        || !Array.isArray(row[2]) || row[2].length > 20 || !row[2].every(validId)
        || !Number.isInteger(row[3]) || (row[3] as number) < -1 || !Number.isSafeInteger(row[4]) || (row[4] as number) < 0) return undefined;
      base.progress[row[0] as number] = { ...((row[1] === 1) ? { retryAttempts: row[2] as number[] } : {}),
        ...((row[3] as number) >= 0 ? { lastActionDay: row[3] as number } : {}), quoteIndex: row[4] as number };
    }
    if (value.harvestDays !== undefined) {
      if (!Array.isArray(value.harvestDays) || value.harvestDays.length > questions.length) return undefined;
      for (const row of value.harvestDays) {
        if (!Array.isArray(row) || row.length !== 2 || !validId(row[0])
          || !Number.isSafeInteger(row[1]) || row[1] < 0 || row[1] > (value.day as number)) return undefined;
        base.progress[row[0]].lastHarvestDay = row[1];
      }
    }
    const seeds: unknown[] = [];
    for (const row of value.seeds) {
      if (!Array.isArray(row) || row.length !== 3 || ![10, 20, 30].includes(row[0] as number) || !kind(row[1])
        || !Number.isSafeInteger(row[2]) || (row[2] as number) < 1 || (row[2] as number) > 10000) return undefined;
      seeds.push({ points: row[0], kind: kind(row[1]), count: row[2] });
    }
    const full = { ...base, ...value, plants: base.plants, progress: base.progress, seeds };
    delete (full as Record<string, unknown>).v;
    delete (full as Record<string, unknown>).kinds;
    const loaded = loadGarden(full, questions);
    if (loaded && value.plannerLayout !== undefined) {
      (loaded as GardenState & { plannerLayout?: PlannerLayout }).plannerLayout = parseGardenLayout(JSON.stringify(value.plannerLayout), questions);
    }
    return loaded;
  } catch { return undefined; }
}

function decode(entry: unknown): Saved | undefined {
  if (!object(entry) || !Number.isSafeInteger(entry.updatedAt) || (entry.updatedAt as number) < 0) return undefined;
  const state = expand(entry.state);
  return state ? { updatedAt: entry.updatedAt as number, state } : undefined;
}

export function readGarden(profileId: string): GardenState | undefined {
  return decode(readMap()[profileId])?.state as GardenState | undefined;
}

export function readGardenEditTime(profileId: string): number | undefined {
  const entry = readMap()[profileId];
  return object(entry) && Number.isSafeInteger(entry.updatedAt) && (entry.updatedAt as number) >= 0
    && (() => { try { return new TextEncoder().encode(JSON.stringify(entry.state)).length <= MAX_GARDEN_BYTES; } catch { return false; } })()
    ? entry.updatedAt as number : undefined;
}

export function readGardenDeletedAt(profileId: string): number | undefined {
  return deletedAt(readMap()[profileId]);
}

function deletedAt(entry: unknown): number | undefined {
  const value = object(entry) ? entry.deletedAt : undefined;
  return Number.isSafeInteger(value) && (value as number) >= 0 ? value as number : undefined;
}

/** Removes this app's save only, retaining a sync tombstone. */
export function deleteGarden(profileId: string): number | undefined {
  if (!/^[A-Za-z0-9_-]+$/.test(profileId)) return undefined;
  const map = readMap();
  const prior = map[profileId];
  const updatedAt = Math.max(Date.now(), (object(prior) && Number.isSafeInteger(prior.updatedAt) ? prior.updatedAt as number : -1) + 1,
    (deletedAt(prior) ?? -1) + 1);
  const next = JSON.stringify({ ...map, [profileId]: { deletedAt: updatedAt } });
  try {
    const storage = globalThis.localStorage;
    if (!storage) return undefined;
    storage.setItem(GARDEN_PLAYERS_KEY, next);
    if (storage.getItem(GARDEN_PLAYERS_KEY) !== next) return undefined;
    notifyProfileChanged(profileId);
    return updatedAt;
  } catch { return undefined; }
}

export function gardenRecord(profileId: string): { state: unknown; updatedAt: number } | undefined {
  const entry = decode(readMap()[profileId]);
  return entry ? { state: sparse(entry.state as GardenState), updatedAt: entry.updatedAt } : undefined;
}

/** Validate and prepare the whole change without modifying the current garden. */
export function prepareGardenImport(state: GardenState, text: string): { state: GardenState; layout: PlannerLayout; dropped: number } {
  const questions = questionsFor(state.questionSet);
  const layout = parseGardenLayout(text, questions);
  const ids = new Set(layout.cells.filter(cell => cell.type === 'question').map(cell => cell.questionId));
  const home = layout.cells.find(cell => cell.type === 'home' && cell.homeCenter)!;
  const fresh = createGarden(state.seed, state.realDate, state.enabled, questions, state.questionSet);
  const plants = Object.fromEntries([...ids].map(id => [id, structuredClone(state.plants[id] ?? fresh.plants[id])]));
  const progress = Object.fromEntries([...ids].map(id => [id, structuredClone(state.progress[id] ?? fresh.progress[id])]));
  const dropped = Object.keys(state.plants).filter(id => !ids.has(Number(id))).length;
  return { layout, dropped, state: { ...structuredClone(state), plants, progress,
    position: `${home.q},${home.r}`, paths: [], closedPaths: [], decorations: {} } };
}

/** Layout is stored alongside the existing v2 save, so older saves remain readable. */
export function readGardenLayout(profileId: string): PlannerLayout | undefined {
  const entry = readMap()[profileId];
  if (!object(entry) || !object(entry.state) || entry.state.plannerLayout === undefined) return undefined;
  try { return parseGardenLayout(JSON.stringify(entry.state.plannerLayout), questionsFor(entry.state.questionSet)); } catch { return undefined; }
}

export function writeGarden(profileId: string, state: GardenState, layout?: PlannerLayout): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(profileId) || !state || typeof state !== 'object') return false;
  const questions = questionsFor(state.questionSet);
  const normalized = loadGarden(state, questions);
  if (!normalized) return false;
  const map = readMap();
  const previous = map[profileId];
  const oldLayout = object(previous) && object(previous.state) ? previous.state.plannerLayout : undefined;
  let keptLayout: PlannerLayout | undefined;
  try {
    const candidate = layout ?? oldLayout;
    if (candidate !== undefined) keptLayout = parseGardenLayout(JSON.stringify(candidate), questions);
  } catch { return false; }
  const packed = { ...(sparse(normalized) as Record<string, unknown>), ...(keptLayout ? { plannerLayout: keptLayout } : {}) };
  const current = decode(previous);
  if (current && object(previous) && JSON.stringify(previous.state) === JSON.stringify(packed)) return true;
  const updatedAt = Math.max(Date.now(), (current?.updatedAt ?? -1) + 1, (deletedAt(previous) ?? -1) + 1);
  const entry = JSON.stringify({ updatedAt, state: packed });
  if (new TextEncoder().encode(entry).length > MAX_GARDEN_BYTES) return false;
  const next = JSON.stringify({ ...map, [profileId]: JSON.parse(entry) });
  try {
    const storage = globalThis.localStorage;
    if (!storage) return false;
    storage.setItem(GARDEN_PLAYERS_KEY, next);
    if (storage.getItem(GARDEN_PLAYERS_KEY) !== next) return false;
    notifyProfileChanged(profileId);
    return true;
  } catch { return false; }
}

export function unpackGardenRecord(value: unknown): GardenState | undefined { return expand(value); }
export function packGardenRecord(state: GardenState): unknown { return sparse(state); }
/** Size is measured on the packed form, which is what both localStorage and Family sync carry.
 * Sync hands this a dense GardenState (with its planner layout attached), and a dense garden
 * runs several times larger than its record: measuring that instead rejected the whole profile
 * record, which silently stopped every profile holding a layout from syncing at all. */
export function validGardenRecord(value: unknown): boolean {
  try {
    const state = expand(value);
    return !!state && new TextEncoder().encode(JSON.stringify(sparse(state))).length <= MAX_GARDEN_BYTES;
  } catch { return false; }
}
