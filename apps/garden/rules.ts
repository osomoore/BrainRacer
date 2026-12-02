import { GARDEN } from '../../src/config/gardenConfig';
import { Rng } from '../../src/core/rng';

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
  /** Waterings since the last seed packet, on distinct days. */
  matureCareCount: number;
  youngCareCount: number;
}
export interface SeedPacket { points: Points; kind: PlantKind; count: number }
export interface QuestionProgress { cooldownUntilMs: number; otherQuestionVisits: number[]; lastActionDay?: number; quoteIndex: number }
export interface GardenState {
  edition?: 'phaser';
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
  progress: Record<number, QuestionProgress>;
}
export interface GardenQuestion { id: number; points: Points; region: string }
export type GardenAction = 'cultivate' | 'water' | 'replant' | 'restore';
export interface AnswerOptions { action?: 'replant'; native?: PlantKind; seed?: PlantKind }
export interface ActionEligibility { eligible: boolean; action?: GardenAction; reason?: 'disabled' | 'cooldown' | 'already-acted-today' | 'no-seed' }
export interface DaySummary { fromDay: number; toDay: number; advanced: number; wilted: number[] }
export type GardenTuning = Record<'wiltAfterDays' | 'wiltChance' | 'wiltChanceFloor' | 'wiltPlantsPerHalving' | 'maxWiltsPerDay', number>;
export interface AnswerSummary { correct: boolean; questionId: number; action?: GardenAction; plant?: Plant; seedAwarded?: boolean; quoteIndex: number; unlocked: string[] }

const pointsOkay = (n: unknown): n is Points => n === 10 || n === 20 || n === 30;
const cloneKind = (kind: PlantKind): PlantKind => ({ variety: kind.variety, color: kind.color });
const healthy = (state: PlantState): state is 'seedling' | 'young' | 'mature' => GARDEN.healthyStates.includes(state);

export function createGarden(seed: number, realDate: string, enabled: readonly Points[], questions: readonly GardenQuestion[] = []): GardenState {
  const state: GardenState = {
    seed: seed >>> 0, day: 0, realDate, enabled: [...new Set(enabled)].filter(pointsOkay), plants: {}, seeds: [],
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

function freshProgress(): QuestionProgress { return { cooldownUntilMs: 0, otherQuestionVisits: [], quoteIndex: 0 }; }
export function effectivePlant(state: GardenState, questionId: number, points?: Points): Plant | undefined {
  const plant = state.plants[questionId];
  if (!plant) return undefined;
  const result = { ...plant, kind: cloneKind(plant.kind) };
  if (points !== undefined && !state.enabled.includes(points)) { result.state = 'mature'; delete result.wiltedFrom; }
  return result;
}
export function effectivePlantFor(state: GardenState, question: GardenQuestion): Plant | undefined {
  return effectivePlant(state, question.id, question.points);
}

function progressFor(state: GardenState, id: number): QuestionProgress { return state.progress[id] ?? (state.progress[id] = freshProgress()); }
export function actionEligibility(state: GardenState, question: GardenQuestion, nowMs: number): ActionEligibility {
  if (!state.enabled.includes(question.points)) return { eligible: false, reason: 'disabled' };
  const p = progressFor(state, question.id);
  if (nowMs < p.cooldownUntilMs && p.otherQuestionVisits.length < GARDEN.cooldownOtherQuestions) return { eligible: false, reason: 'cooldown' };
  if (p.lastActionDay === state.day) return { eligible: false, reason: 'already-acted-today' };
  const plant = effectivePlantFor(state, question);
  if (!plant) return { eligible: false };
  if (plant.state === 'wild') return { eligible: true, action: 'cultivate' };
  if (plant.state === 'wilting') return { eligible: true, action: 'restore' };
  if (plant.state === 'seedling' || plant.state === 'young' || plant.state === 'mature') return { eligible: true, action: 'water' };
  return { eligible: true, action: 'replant' };
}

function pickSeed(state: GardenState, points: Points, supplied?: PlantKind): PlantKind | undefined {
  if (supplied) {
    const packet = state.seeds.find(s => s.points === points && s.count > 0 && s.kind.variety === supplied.variety && s.kind.color === supplied.color);
    if (!packet) return undefined;
    packet.count--;
    if (!packet.count) state.seeds.splice(state.seeds.indexOf(packet), 1);
    return cloneKind(supplied);
  }
  const packet = state.seeds.find(s => s.points === points && s.count > 0);
  if (!packet) return undefined;
  packet.count--;
  if (!packet.count) state.seeds.splice(state.seeds.indexOf(packet), 1);
  return cloneKind(packet.kind);
}

export function unlockCompletedRegions(state: GardenState, questions: readonly GardenQuestion[]): string[] {
  const newly: string[] = [];
  const regions = [...new Set(questions.map(q => q.region))];
  for (const region of regions) {
    const enabledQuestions = questions.filter(q => q.region === region && state.enabled.includes(q.points));
    if (!enabledQuestions.length) continue; // An all-disabled region is not vacuously complete.
    if (enabledQuestions.every(q => { const p = effectivePlantFor(state, q); return !!p && healthy(p.state); }) && !state.unlocked.includes(region)) {
      state.unlocked.push(region); newly.push(region);
    }
  }
  return newly;
}

export function applyAnswer(state: GardenState, question: GardenQuestion, correct: boolean, nowMs: number, questions: readonly GardenQuestion[], options: AnswerOptions = {}): AnswerSummary {
  const p = progressFor(state, question.id);
  if (!correct) {
    const eligible = actionEligibility(state, question, nowMs);
    if (!eligible.eligible) return { correct: false, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
    p.otherQuestionVisits = [];
    p.cooldownUntilMs = Math.max(p.cooldownUntilMs, nowMs + GARDEN.cooldownMs);
    return { correct: false, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
  }
  const eligibility = actionEligibility(state, question, nowMs);
  if (!eligibility.eligible || !eligibility.action) return { correct: true, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
  const plant = state.plants[question.id];
  if (!plant) return { correct: true, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
  const action: GardenAction = options.action === 'replant' && plant.state !== 'wild' ? 'replant' : eligibility.action;
  let seedAwarded = false;
  if (action === 'cultivate' || action === 'replant') {
    const fromSeed = options.seed ? pickSeed(state, question.points, options.seed) : undefined;
    if (options.seed && !fromSeed) return { correct: true, questionId: question.id, quoteIndex: p.quoteIndex, unlocked: [] };
    plant.kind = fromSeed ?? cloneKind(options.native ?? nativeKind(state.seed, question.id));
    plant.state = 'seedling'; delete plant.wiltedFrom; plant.plantedDay = state.day; plant.lastCareDay = state.day; plant.matureCareCount = 0; plant.youngCareCount = 0;
  } else if (action === 'restore') {
    plant.state = plant.wiltedFrom ?? 'mature'; delete plant.wiltedFrom; plant.lastCareDay = state.day;
  } else if (plant.state === 'seedling') {
    plant.state = 'young'; plant.lastCareDay = state.day;
  } else if (plant.state === 'young') {
    plant.lastCareDay = state.day; plant.youngCareCount++;
    if (plant.youngCareCount >= 2) plant.state = 'mature';
  } else if (plant.state === 'mature') {
    plant.lastCareDay = state.day; plant.matureCareCount++;
    if (plant.matureCareCount >= GARDEN.matureWateringsForSeed) {
      plant.matureCareCount = 0; seedAwarded = true;
      const packet = state.seeds.find(s => s.points === question.points && s.kind.variety === plant.kind.variety && s.kind.color === plant.kind.color);
      if (packet) packet.count++; else state.seeds.push({ points: question.points, kind: cloneKind(plant.kind), count: 1 });
    }
  }
  p.lastActionDay = state.day; p.cooldownUntilMs = 0; p.otherQuestionVisits = []; p.quoteIndex++;
  const unlocked = unlockCompletedRegions(state, questions);
  return { correct: true, questionId: question.id, action, plant: { ...plant, kind: cloneKind(plant.kind) }, seedAwarded, quoteIndex: p.quoteIndex, unlocked };
}

export function recordQuestionVisited(state: GardenState, questionId: number, nowMs: number): void {
  for (const [id, p] of Object.entries(state.progress)) {
    const n = Number(id);
    if (n === questionId || nowMs >= p.cooldownUntilMs || nowMs < p.cooldownUntilMs - GARDEN.cooldownMs) continue;
    if (p.otherQuestionVisits.length < GARDEN.cooldownOtherQuestions && !p.otherQuestionVisits.includes(questionId)) {
      p.otherQuestionVisits.push(questionId);
    }
  }
}

export function setEnabledCategories(state: GardenState, enabled: readonly Points[], questions: readonly GardenQuestion[]): void {
  state.enabled = [...new Set(enabled)].filter(pointsOkay);
  unlockCompletedRegions(state, questions);
}

export function advanceGardenDay(state: GardenState, realDate: string, questions: readonly GardenQuestion[], days = 1, tuning: GardenTuning = GARDEN): DaySummary {
  const fromDay = state.day, wilted: number[] = [];
  const count = Math.max(0, Math.floor(days));
  const cultivated = questions.filter(q => state.enabled.includes(q.points) && state.plants[q.id] && state.plants[q.id].state !== 'wild');
  const active = cultivated.filter(q => healthy(state.plants[q.id].state));
  const chance = Math.max(tuning.wiltChanceFloor, tuning.wiltChance * Math.pow(0.5, Math.floor(Math.max(0, cultivated.length - 1) / Math.max(1, tuning.wiltPlantsPerHalving))));
  for (let elapsed = 0; elapsed < count; elapsed++) {
    if (tuning.maxWiltsPerDay <= 0 || chance <= 0 || wilted.length === active.length) {
      state.day += count - elapsed;
      break;
    }
    state.day++;
    const rng = new Rng((state.seed ^ Math.imul(state.day, 0x85ebca6b)) >>> 0);
    const eligible = active.filter(q => {
      const plant = state.plants[q.id];
      return healthy(plant.state) && state.day - plant.lastCareDay >= tuning.wiltAfterDays;
    });
    let dayWilts = 0;
    for (const q of rng.shuffle(eligible)) {
      const plant = state.plants[q.id];
      if (healthy(plant.state) && rng.chance(chance)) {
        plant.wiltedFrom = plant.state; plant.state = 'wilting'; wilted.push(q.id);
        dayWilts++;
        if (dayWilts >= tuning.maxWiltsPerDay) break;
      }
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
  const out = createGarden(raw.seed!, raw.realDate, raw.enabled, questions);
  if (raw.edition === 'phaser') out.edition = raw.edition;
  out.day = raw.day!;
  for (const q of questions) {
    const p = raw.plants[q.id];
    if (!p || !['wild', 'seedling', 'young', 'wilting', 'mature'].includes(p.state) || !p.kind || typeof p.kind.variety !== 'string' || !Number.isFinite(p.kind.color)) continue;
    out.plants[q.id] = { ...p, kind: cloneKind(p.kind), plantedDay: Number.isInteger(p.plantedDay) ? p.plantedDay : 0, lastCareDay: Number.isInteger(p.lastCareDay) ? p.lastCareDay : 0, matureCareCount: Number.isInteger(p.matureCareCount) ? p.matureCareCount : 0, youngCareCount: Number.isInteger(p.youngCareCount) ? p.youngCareCount : 0 };
  }
  if (Array.isArray(raw.seeds)) out.seeds = raw.seeds.filter(s => s && pointsOkay(s.points) && Number.isInteger(s.count) && s.count > 0 && s.kind && typeof s.kind.variety === 'string' && Number.isFinite(s.kind.color)).map(s => ({ points: s.points, count: s.count, kind: cloneKind(s.kind) }));
  if (typeof raw.position === 'string') out.position = raw.position;
  if (Array.isArray(raw.unlocked)) out.unlocked = raw.unlocked.filter((s): s is string => typeof s === 'string');
  if (raw.decorations && typeof raw.decorations === 'object') out.decorations = Object.fromEntries(Object.entries(raw.decorations).filter(([k, v]) => typeof k === 'string' && typeof v === 'string'));
  if (Array.isArray(raw.paths)) out.paths = raw.paths.filter((s): s is string => typeof s === 'string');
  if (raw.progress && typeof raw.progress === 'object') for (const q of questions) {
    const p = raw.progress[q.id];
    if (p && Number.isFinite(p.cooldownUntilMs)) out.progress[q.id] = { cooldownUntilMs: p.cooldownUntilMs, otherQuestionVisits: Array.isArray(p.otherQuestionVisits) ? [...new Set(p.otherQuestionVisits.filter(Number.isInteger))] : [], ...(Number.isInteger(p.lastActionDay) ? { lastActionDay: p.lastActionDay } : {}), quoteIndex: Number.isInteger(p.quoteIndex) ? Math.max(0,p.quoteIndex) : 0 };
  }
  return out;
}
