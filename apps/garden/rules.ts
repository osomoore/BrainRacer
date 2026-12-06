import { GARDEN } from '../../src/config/gardenConfig';
import { Rng } from '../../src/core/rng';
import { gardenEdition, isGardenBasics, isGardenEditionId, type GardenEditionId } from './editions';

export type Points = 10 | 20 | 30;
export type PlantState = 'wild' | 'seedling' | 'young' | 'wilting' | 'mature';
export interface PlantKind { variety: string; color: number }
export interface Plant {
  state: PlantState;
  kind: PlantKind;
  plantedDay: number;
  lastCareDay: number;
  /** Previous healthy stage, retained while wilting. */
  wiltedFrom?: Exclude<PlantState, 'wild' | 'wilting'>;
  /** Successful waterings of a healthy mature plant since it last dropped a seed. */
  matureCareCount: number;
  /** Older saves used a separate harvest action. These plants start one pip from a seed. */
  seedReady?: boolean;
  youngCareCount: number;
}
export interface SeedPacket { points: Points; kind: PlantKind; count: number }
export interface QuestionProgress { retryAttempts?: number[]; lastActionDay?: number; lastHarvestDay?: number; quoteIndex: number }
export interface GardenState {
  questionSet?: GardenEditionId;
  edition?: 'phaser';
  worldLayout?: 'regional';
  seed: number;
  day: number;
  realDate: string;
  enabled: Points[];
  plants: Record<number, Plant>;
  seeds: SeedPacket[];
  position: string;
  unlocked: string[];
  decorations: Record<string, string>;
  paths: string[];
  closedPaths?: string[];
  progress: Record<number, QuestionProgress>;
}
export interface GardenQuestion { id: number; points: Points; region: string }
export type GardenAction = 'cultivate' | 'water' | 'replant';
export interface AnswerOptions { action?: GardenAction; native?: PlantKind; seed?: PlantKind; study?: boolean }
export interface ActionEligibility { eligible: boolean; actions: GardenAction[]; reason?: 'disabled' | 'cooldown' | 'already-acted-today' | 'unavailable' }
export interface DaySummary { fromDay: number; toDay: number; advanced: number; wilted: number[] }
export type GardenTuning = Record<'dailyWiltFraction' | 'minWiltsPerDay' | 'maxWiltsPerDay', number>;
export interface AnswerSummary { correct: boolean; questionId: number; action?: GardenAction; plant?: Plant; seedCollected?: boolean; quoteIndex: number; unlocked: string[] }

const pointsOkay = (n: unknown): n is Points => n === 10 || n === 20 || n === 30;
const cloneKind = (kind: PlantKind): PlantKind => ({ variety: kind.variety, color: kind.color });
const healthy = (state: PlantState): state is 'seedling' | 'young' | 'mature' => GARDEN.healthyStates.includes(state);

export function createGarden(seed: number, realDate: string, enabled: readonly Points[], questions: readonly GardenQuestion[] = [], questionSet?: GardenEditionId): GardenState {
  const fixedEnabled: Points[] = questionSet && isGardenBasics(gardenEdition(questionSet)) ? [10] : [...new Set(enabled)].filter(pointsOkay);
  const state: GardenState = {
    ...(questionSet ? { questionSet } : {}), seed: seed >>> 0, day: 0, realDate, enabled: fixedEnabled, plants: {}, seeds: [],
    position: '0,0', unlocked: [], decorations: {}, paths: [], progress: {},
  };
  for (const q of questions) {
    state.plants[q.id] = { state: 'wild', kind: nativeKind(seed, q.id), plantedDay: 0, lastCareDay: 0, matureCareCount: 0, youngCareCount: 0 };
    state.progress[q.id] = freshProgress();
  }
  return state;
}

export function nativeKind(seed: number, questionId: number): PlantKind {
  const rng = new Rng((seed ^ Math.imul(questionId, 0x9e3779b1)) >>> 0);
  return { variety: `native-${rng.int(1, 5)}`, color: rng.pick(GARDEN.seedColors) };
}

function freshProgress(): QuestionProgress { return { quoteIndex: 0 }; }
export function effectivePlant(state: GardenState, questionId: number, points?: Points, disabledStage: PlantState = 'mature'): Plant | undefined {
  const plant = state.plants[questionId];
  if (!plant) return undefined;
  const result = { ...plant, kind: cloneKind(plant.kind) };
  if (points !== undefined && !state.enabled.includes(points)) { result.state = disabledStage; delete result.wiltedFrom; delete result.seedReady; }
  return result;
}

const STAGE_VALUE: Record<'wild' | 'seedling' | 'young' | 'mature', number> = { wild: 0, seedling: 1, young: 2, mature: 3 };

/** Average growth across a region's enabled, planted questions, for plants whose
 * point level is disabled (so a disabled level reads as "about where the region is"
 * instead of forcing it to the top stage). A wilting plant counts at its prior
 * healthy stage, capped below mature so wilting never reads as fully grown. */
export function regionGrowthStage(state: GardenState, region: string, questions: readonly GardenQuestion[]): PlantState {
  const plants = questions
    .filter(q => q.region === region && state.enabled.includes(q.points) && !!state.plants[q.id])
    .map(q => state.plants[q.id]);
  if (!plants.length) return 'wild';
  if (plants.every(p => p.state === 'mature')) return 'mature';
  const valueOf = (p: Plant) => p.state === 'wilting' ? Math.min(2, STAGE_VALUE[p.wiltedFrom ?? 'mature']) : STAGE_VALUE[p.state];
  const average = plants.reduce((sum, p) => sum + valueOf(p), 0) / plants.length;
  return (['wild', 'seedling', 'young'] as const)[Math.min(2, Math.floor(average))];
}

export function effectivePlantFor(state: GardenState, question: GardenQuestion, questions: readonly GardenQuestion[]): Plant | undefined {
  if (!state.enabled.includes(question.points)) {
    return effectivePlant(state, question.id, question.points, regionGrowthStage(state, question.region, questions));
  }
  return effectivePlant(state, question.id, question.points);
}

function progressFor(state: GardenState, id: number): QuestionProgress { return state.progress[id] ?? (state.progress[id] = freshProgress()); }
export function actionEligibility(state: GardenState, question: GardenQuestion, study = false): ActionEligibility {
  if (!state.enabled.includes(question.points)) return { eligible: false, actions: [], reason: 'disabled' };
  const p = state.progress[question.id];
  const plant = state.plants[question.id];
  if (!plant) return { eligible: false, actions: [], reason: 'unavailable' };
  if (!study && p?.retryAttempts && p.retryAttempts.length < GARDEN.cooldownOtherQuestions) {
    if (plant.state === 'wilting' && p.lastActionDay !== state.day) return { eligible: true, actions: ['water'] };
    return { eligible: false, actions: [], reason: 'cooldown' };
  }
  const actions: GardenAction[] = [];
  if (p?.lastActionDay !== state.day) {
    if (plant.state === 'wild') actions.push('cultivate', 'replant');
    else actions.push('water', 'replant');
  }
  if (p?.lastActionDay === state.day && plant.state !== 'wild') actions.push('replant');
  return actions.length ? { eligible: true, actions } : { eligible: false, actions, reason: 'already-acted-today' };
}

function matchingSeed(state: GardenState, kind: PlantKind) {
  return state.seeds.find(s => s.count > 0 && s.kind.variety === kind.variety && s.kind.color === kind.color);
}

export function unlockCompletedRegions(state: GardenState, questions: readonly GardenQuestion[]): string[] {
  const newly: string[] = [];
  const regions = [...new Set(questions.map(q => q.region))];
  for (const region of regions) {
    const enabledQuestions = questions.filter(q => q.region === region && state.enabled.includes(q.points));
    if (!enabledQuestions.length) continue; // An all-disabled region is not vacuously complete.
    if (enabledQuestions.every(q => { const p = effectivePlantFor(state, q, questions); return !!p && healthy(p.state); }) && !state.unlocked.includes(region)) {
      state.unlocked.push(region); newly.push(region);
    }
  }
  return newly;
}

export function matureSeedProgress(plant: Plant): number {
  const beforeDrop = GARDEN.matureWateringsForSeed - 1;
  return plant.seedReady ? beforeDrop : Math.min(beforeDrop, Math.max(0, plant.matureCareCount));
}

export function applyAnswer(state: GardenState, question: GardenQuestion, correct: boolean, questions: readonly GardenQuestion[], options: AnswerOptions = {}): AnswerSummary {
  const p = progressFor(state, question.id);
  const summary: AnswerSummary = { correct, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
  const { actions } = actionEligibility(state, question, options.study);
  const action = options.action ?? actions.find(action => action !== 'replant');
  if (!action || !actions.includes(action)) return summary;
  const wiltedWatering = action === 'water' && state.plants[question.id].state === 'wilting';
  const seed = action === 'replant' && options.seed ? matchingSeed(state, options.seed) : undefined;
  if (action === 'replant' && options.seed && !seed) return summary;

  for (const [id, progress] of Object.entries(state.progress)) {
    const attempts = progress.retryAttempts;
    if (Number(id) === question.id || !attempts || attempts.includes(question.id)) continue;
    attempts.push(question.id);
    if (attempts.length >= GARDEN.cooldownOtherQuestions) delete progress.retryAttempts;
  }
  if (!correct) {
    if (!wiltedWatering) p.retryAttempts = [];
    return summary;
  }

  const plant = state.plants[question.id];
  if (action === 'cultivate' || action === 'replant') {
    plant.kind = cloneKind(seed?.kind ?? options.native ?? nativeKind(state.seed, question.id));
    if (seed && --seed.count === 0) state.seeds.splice(state.seeds.indexOf(seed), 1);
    plant.state = 'seedling';
    plant.plantedDay = state.day;
    plant.matureCareCount = 0;
    plant.youngCareCount = 0;
    delete plant.wiltedFrom;
    delete plant.seedReady;
  } else if (plant.state === 'wilting') {
    plant.state = plant.wiltedFrom ?? 'mature';
    delete plant.wiltedFrom;
  } else if (plant.state === 'seedling') {
    plant.state = 'young';
  } else if (plant.state === 'young') {
    // Keep the legacy counter for saved gardens, but one young-stage watering matures the plant.
    plant.youngCareCount++;
    plant.state = 'mature';
  } else {
    plant.matureCareCount = matureSeedProgress(plant) + 1;
    if (plant.matureCareCount >= GARDEN.matureWateringsForSeed) {
      const kind = plant.kind.variety.startsWith('native-') ? options.native ?? plant.kind : plant.kind;
      const packet = matchingSeed(state, kind);
      if (packet) packet.count++;
      else state.seeds.push({ points: question.points, kind: cloneKind(kind), count: 1 });
      plant.matureCareCount = 0;
      delete plant.seedReady;
      summary.seedCollected = true;
    }
  }
  plant.lastCareDay = state.day;
  p.lastActionDay = state.day;
  delete p.retryAttempts;
  p.quoteIndex++;
  const unlocked = unlockCompletedRegions(state, questions);
  return { ...summary, action, plant: { ...plant, kind: cloneKind(plant.kind) }, quoteIndex: p.quoteIndex, unlocked };
}

export function setEnabledCategories(state: GardenState, enabled: readonly Points[], questions: readonly GardenQuestion[]): void {
  if (state.questionSet && isGardenBasics(gardenEdition(state.questionSet))) return;
  state.enabled = [...new Set(enabled)].filter(pointsOkay);
  unlockCompletedRegions(state, questions);
}

/** Change which question levels a player plays. Levels are independent: any
 * non-empty subset of 10/20/30 is legal. Plants and progress for a level that
 * stays on or stays off are left completely untouched; a level switching off
 * resets to a fresh wild plant, and a level switching on starts fresh as a
 * seedling. An empty requested set is a no-op. */
export function setAllowance(state: GardenState, enabled: readonly Points[], questions: readonly GardenQuestion[]): void {
  if (state.questionSet && isGardenBasics(gardenEdition(state.questionSet))) return;
  const normalized = [...new Set(enabled)].filter(pointsOkay);
  if (!normalized.length) return;
  const was = new Set(state.enabled);
  const now = new Set(normalized);
  for (const q of questions) {
    const wasOn = was.has(q.points), nowOn = now.has(q.points);
    if (wasOn === nowOn || !state.plants[q.id]) continue;
    state.plants[q.id] = {
      state: nowOn ? 'seedling' : 'wild',
      kind: nativeKind(state.seed, q.id),
      plantedDay: state.day,
      lastCareDay: state.day,
      matureCareCount: 0,
      youngCareCount: 0,
    };
    state.progress[q.id] = freshProgress();
  }
  state.enabled = normalized;
  unlockCompletedRegions(state, questions);
}

export function advanceGardenDay(state: GardenState, realDate: string, questions: readonly GardenQuestion[], days = 1, tuning: GardenTuning = GARDEN): DaySummary {
  const fromDay = state.day, wilted: number[] = [];
  const count = Math.max(0, Math.floor(days));
  const cultivated = questions.filter(q => state.enabled.includes(q.points) && state.plants[q.id] && state.plants[q.id].state !== 'wild');
  const dailyTarget = cultivated.length === 0 ? 0 : Math.min(
    Math.max(0, tuning.maxWiltsPerDay),
    Math.max(Math.max(0, tuning.minWiltsPerDay), Math.ceil(cultivated.length * tuning.dailyWiltFraction)),
  );
  if (dailyTarget === 0 || !cultivated.some(q => healthy(state.plants[q.id].state))) {
    state.day += count;
    state.realDate = realDate;
    return { fromDay, toDay: state.day, advanced: state.day - fromDay, wilted };
  }
  for (let elapsed = 0; elapsed < count; elapsed++) {
    state.day++;
    const rng = new Rng((state.seed ^ Math.imul(state.day, 0x85ebca6b)) >>> 0);
    const eligible = cultivated.filter(q => healthy(state.plants[q.id].state));
    for (const q of rng.shuffle(eligible).slice(0, dailyTarget)) {
      const plant = state.plants[q.id];
      if (!healthy(plant.state)) continue;
      plant.wiltedFrom = plant.state;
      plant.state = 'wilting';
      wilted.push(q.id);
    }
    if (!cultivated.some(q => healthy(state.plants[q.id].state))) {
      state.day += count - elapsed - 1;
      break;
    }
  }
  state.realDate = realDate;
  return { fromDay, toDay: state.day, advanced: state.day - fromDay, wilted };
}

export function catchUpGarden(state: GardenState, realDate: string, questions: readonly GardenQuestion[], tuning: GardenTuning = GARDEN): DaySummary {
  const from = Date.parse(`${state.realDate}T00:00:00Z`), to = Date.parse(`${realDate}T00:00:00Z`);
  const delta = Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, Math.floor((to - from) / 86_400_000)) : 0;
  const targetDate = !Number.isFinite(from) || !Number.isFinite(to) || to < from ? state.realDate : realDate;
  return advanceGardenDay(state, targetDate, questions, delta, tuning);
}

export function isGardenComplete(state: GardenState, questions: readonly GardenQuestion[]): boolean {
  return questions.some(q => state.enabled.includes(q.points)) && questions.filter(q => state.enabled.includes(q.points)).every(q => !!state.plants[q.id] && healthy(state.plants[q.id].state));
}

export function loadGarden(value: unknown, questions: readonly GardenQuestion[]): GardenState | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Partial<GardenState>;
  if (!Number.isFinite(raw.seed) || !Number.isInteger(raw.day) || (raw.day ?? -1) < 0
    || typeof raw.realDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.realDate)) return undefined;
  if (!Array.isArray(raw.enabled) || !raw.enabled.every(pointsOkay) || !raw.plants || typeof raw.plants !== 'object') return undefined;
  const questionIds = new Set(questions.map(q => q.id));
  const questionSet = isGardenEditionId(raw.questionSet) ? raw.questionSet : undefined;
  const out = createGarden(raw.seed!, raw.realDate, raw.enabled, questions, questionSet);
  if (raw.edition === 'phaser') out.edition = raw.edition;
  if (raw.worldLayout === 'regional') out.worldLayout = raw.worldLayout;
  out.day = raw.day!;
  for (const q of questions) {
    const p = raw.plants[q.id];
    if (!p || !['wild', 'seedling', 'young', 'wilting', 'mature'].includes(p.state) || !p.kind || typeof p.kind.variety !== 'string' || !Number.isFinite(p.kind.color)) continue;
    out.plants[q.id] = { ...p, kind: cloneKind(p.kind), plantedDay: Number.isInteger(p.plantedDay) ? p.plantedDay : 0, lastCareDay: Number.isInteger(p.lastCareDay) ? p.lastCareDay : 0, matureCareCount: Number.isInteger(p.matureCareCount) ? p.matureCareCount : 0, youngCareCount: Number.isInteger(p.youngCareCount) ? p.youngCareCount : 0 };
    if (p.seedReady === true && (p.state === 'mature' || p.state === 'wilting' && p.wiltedFrom === 'mature')) {
      out.plants[q.id].seedReady = true;
    } else {
      delete out.plants[q.id].seedReady;
    }
  }
  if (Array.isArray(raw.seeds)) out.seeds = raw.seeds.filter(s => s && pointsOkay(s.points) && Number.isInteger(s.count) && s.count > 0 && s.kind && typeof s.kind.variety === 'string' && Number.isFinite(s.kind.color)).map(s => ({ points: s.points, count: s.count, kind: cloneKind(s.kind) }));
  if (typeof raw.position === 'string') out.position = raw.position;
  if (Array.isArray(raw.unlocked)) out.unlocked = raw.unlocked.filter((s): s is string => typeof s === 'string');
  if (raw.decorations && typeof raw.decorations === 'object') out.decorations = Object.fromEntries(Object.entries(raw.decorations).filter(([k, v]) => typeof k === 'string' && typeof v === 'string'));
  if (Array.isArray(raw.paths)) out.paths = raw.paths.filter((s): s is string => typeof s === 'string');
  if (Array.isArray(raw.closedPaths)) out.closedPaths = raw.closedPaths.filter((s): s is string => typeof s === 'string');
  if (raw.progress && typeof raw.progress === 'object') for (const q of questions) {
    const p = raw.progress[q.id];
    if (!p) continue;
    const attempts = Array.isArray(p.retryAttempts)
      ? [...new Set(p.retryAttempts.filter(id => id !== q.id && questionIds.has(id)))]
      : undefined;
    out.progress[q.id] = {
      ...(attempts && attempts.length < GARDEN.cooldownOtherQuestions ? { retryAttempts: attempts } : {}),
      ...(Number.isInteger(p.lastActionDay) ? { lastActionDay: p.lastActionDay } : {}),
      ...(Number.isSafeInteger(p.lastHarvestDay) && p.lastHarvestDay! >= 0 ? { lastHarvestDay: p.lastHarvestDay } : {}),
      quoteIndex: Number.isInteger(p.quoteIndex) ? Math.max(0, p.quoteIndex) : 0,
    };
  }
  return out;
}
