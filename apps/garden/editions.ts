/**
 * Garden editions: which JBQ question set an island is grown from.
 *
 * `jbq` is the regular game — all 576 questions, three point levels the player
 * may switch on and off, and the four-meet study schedule. The two Basics
 * editions each study 144 of the 10-point questions in eight regions of their
 * own, have no point-level allowance, and follow the Basics focus tables.
 *
 * Everything that used to branch on a question's point value goes through this
 * module instead, so the rest of the app has one place to ask "what does this
 * edition do". Keep it free of Phaser and of `world.ts` so it stays testable
 * and cycle-free.
 */
import {
  JBQ_BASICS_EDITION_IDS, JBQ_BASICS_EDITION_LABELS, JBQ_BASICS_QUESTION_RANGE,
  JBQ_BASICS_REGION_LABELS, JBQ_BASICS_REGIONS, jbqBasicsRegion,
  type JbqBasicsEditionId,
} from '../../src/data/jbqBasicsTopics';
import { jbqBasicsFocus } from '../../src/data/jbqBasicsSchedule';
import { JBQ_GARDEN_TOPICS } from '../../src/data/jbqGardenTopics';
import { jbqRange } from '../../src/challenge/jbqScope';
import type { ScheduleInput } from './world';
import type { GardenQuestion } from './questions';
import type { Points } from './rules';
// The import attribute is required: `rules.ts` and `world.ts` import this module, and the
// Playwright e2e specs import those, where Node's native loader refuses a bare JSON import.
import rawQuestions from '../../src/data/jbq.json' with { type: 'json' };

export type GardenEditionId = 'jbq' | JbqBasicsEditionId;
/** Which plant a question grows. Named for the art rosters, not the save format. */
export type GardenPlantTier = 'flower' | 'shrub' | 'tree';
/** The study windows the garden offers. `none` pauses the focus; it has no range. */
export type GardenFocusMode = 'week' | 'month' | 'all';

export interface GardenEdition {
  id: GardenEditionId;
  label: string;
  /** Set on the Basics editions; absent on regular JBQ. */
  basics?: JbqBasicsEditionId;
  /** Inclusive question numbers this edition studies. */
  questionRange: readonly [number, number];
  /** Point levels the player may switch on and off. Basics has a single fixed level. */
  pointLevels: readonly Points[];
  /** False on Basics: no point-level allowance, no per-level Study Focus rows. */
  allowsPointLevels: boolean;
}

const ALL_POINTS: readonly Points[] = [10, 20, 30];

export const GARDEN_EDITIONS: Record<GardenEditionId, GardenEdition> = {
  jbq: {
    id: 'jbq', label: 'JBQ', questionRange: [1, 576],
    pointLevels: ALL_POINTS, allowsPointLevels: true,
  },
  ...Object.fromEntries(JBQ_BASICS_EDITION_IDS.map(id => [id, {
    id, label: JBQ_BASICS_EDITION_LABELS[id], basics: id,
    questionRange: JBQ_BASICS_QUESTION_RANGE[id],
    pointLevels: [10] as readonly Points[], allowsPointLevels: false,
  }])) as Record<JbqBasicsEditionId, GardenEdition>,
};

/** Setup order: regular JBQ first, then the Basics seasons. */
export const GARDEN_EDITION_IDS: readonly GardenEditionId[] = ['jbq', ...JBQ_BASICS_EDITION_IDS];

export const isGardenEditionId = (value: unknown): value is GardenEditionId =>
  typeof value === 'string' && Object.hasOwn(GARDEN_EDITIONS, value);

/** The edition a save asks for, falling back to regular JBQ for older saves. */
export function gardenEdition(id: unknown): GardenEdition {
  return isGardenEditionId(id) ? GARDEN_EDITIONS[id] : GARDEN_EDITIONS.jbq;
}

export const isGardenBasics = (edition: GardenEdition): boolean => !!edition.basics;

const ALL_ROWS = (rawQuestions as GardenQuestion[]).slice().sort((a, b) => a.id - b.id);

const questionCache = new Map<GardenEditionId, readonly GardenQuestion[]>();

/**
 * The edition's questions, ascending by id, with `region` rewritten to the
 * edition's own region keys. These rows are what the island, the save and the
 * question panels are all built from.
 */
export function gardenEditionQuestions(edition: GardenEdition): readonly GardenQuestion[] {
  const cached = questionCache.get(edition.id);
  if (cached) return cached;
  const [from, to] = edition.questionRange;
  const rows = ALL_ROWS.filter(row => row.id >= from && row.id <= to).map(row =>
    edition.basics ? { ...row, region: jbqBasicsRegion(edition.basics, row.id) } : row);
  questionCache.set(edition.id, rows);
  return rows;
}

/** Region key -> display name, in island order. */
export function gardenEditionRegions(edition: GardenEdition): Record<string, string> {
  return edition.basics ? JBQ_BASICS_REGION_LABELS[edition.basics] : JBQ_GARDEN_TOPICS;
}

export function gardenEditionRegionKeys(edition: GardenEdition): readonly string[] {
  return edition.basics
    ? JBQ_BASICS_REGIONS[edition.basics].map(region => region.id)
    : Object.keys(JBQ_GARDEN_TOPICS);
}

const TIER_BY_POINTS: Record<Points, GardenPlantTier> = { 10: 'flower', 20: 'shrub', 30: 'tree' };
const TIER_BY_DIFFICULTY: Record<string, GardenPlantTier> = { easy: 'flower', medium: 'shrub', hard: 'tree' };

/**
 * Which plant a question grows: the point value on regular JBQ, the reviewed
 * Easy/Medium/Hard tier on Basics. A Basics question with no tier in the data
 * falls back to a flower rather than throwing, so a stale jbq.json still runs.
 */
export function gardenPlantTier(edition: GardenEdition, question: { points: Points; difficulty?: string }): GardenPlantTier {
  if (!edition.basics) return TIER_BY_POINTS[question.points];
  return TIER_BY_DIFFICULTY[question.difficulty ?? ''] ?? 'flower';
}

/** Trees carry the fruit colour; flowers and bushes use the region's flower palette. */
export const gardenTierHasFruit = (tier: GardenPlantTier): boolean => tier === 'tree';

export type GardenTerritory = 0 | 1 | 2 | 3;

/**
 * The four bands that drive the island's internal water and bridges. Regular
 * JBQ bands by its four cumulative meets, highest ids first. Basics has two
 * meets, so its 144 questions are banded into four equal 36-question slices
 * the same way round, keeping the rivers looking like the regular game's.
 */
export function gardenEditionTerritory(edition: GardenEdition, question: { id: number; points: Points }): GardenTerritory {
  if (!edition.basics) {
    const top: Record<Points, number> = { 10: 288, 20: 480, 30: 576 };
    const perMeet: Record<Points, number> = { 10: 72, 20: 48, 30: 24 };
    return clampTerritory(Math.floor((top[question.points] - question.id) / perMeet[question.points]));
  }
  const [, to] = edition.questionRange;
  return clampTerritory(Math.floor((to - question.id) / 36));
}

const clampTerritory = (n: number): GardenTerritory => Math.min(3, Math.max(0, n)) as GardenTerritory;

/** Inclusive question range a focus window covers. `all` is the whole edition. */
export function gardenEditionFocusRange(
  edition: GardenEdition, mode: GardenFocusMode, date: string, points: Points = 10,
): { from: number; to: number } {
  if (edition.basics) {
    if (mode === 'all') {
      const [from, to] = edition.questionRange;
      return { from, to };
    }
    const [from, to] = jbqBasicsFocus(edition.basics, date)[mode];
    return { from, to };
  }
  const { from, to } = jbqRange(points, mode, date);
  return { from, to };
}

/**
 * The questions in Study Focus on a date. Regular JBQ unions the focused point
 * levels that are also switched on; Basics has one fixed level, so its whole
 * focus range applies.
 */
export function gardenStudyIds(options: {
  edition: GardenEdition;
  book: readonly { id: number; points: Points }[];
  mode: GardenFocusMode;
  date: string;
  /** Regular JBQ only: the levels switched on, and the levels Focus is on for. */
  enabled?: readonly Points[];
  focusPoints?: readonly Points[];
}): Set<number> {
  const { edition, book, mode, date } = options;
  const ids = new Set<number>();
  if (edition.basics) {
    const { from, to } = gardenEditionFocusRange(edition, mode, date);
    for (const question of book) if (question.id >= from && question.id <= to) ids.add(question.id);
    return ids;
  }
  const enabled = options.enabled ?? edition.pointLevels;
  const focusPoints = options.focusPoints ?? edition.pointLevels;
  for (const points of enabled) {
    if (!focusPoints.includes(points)) continue;
    const { from, to } = gardenEditionFocusRange(edition, mode, date, points);
    for (const question of book) {
      if (question.points === points && question.id >= from && question.id <= to) ids.add(question.id);
    }
  }
  return ids;
}

/**
 * The questions introduced this study week, highlighted as new on the island.
 * Regular JBQ reads its schedule rows; Basics reads its weekly focus.
 */
export function gardenNewQuestionIds(
  edition: GardenEdition,
  rows: readonly { id: number; points: Points }[],
  date: string,
  schedule: readonly ScheduleInput[] = [],
): number[] {
  if (edition.basics) {
    const [from, to] = jbqBasicsFocus(edition.basics, date).week;
    return rows.filter(row => row.id >= from && row.id <= to).map(row => row.id);
  }
  const weeks = schedule.filter(row => row.kind === 'week');
  const week = weeks.filter(row => row.date <= date).at(-1) ?? weeks[0];
  if (!week) return [];
  const ranges: Record<Points, readonly [number, number]> = { 10: week.r10, 20: week.r20, 30: week.r30 };
  return rows.filter(row => row.id >= ranges[row.points][0] && row.id <= ranges[row.points][1]).map(row => row.id);
}

/** The point levels a new garden starts with. Basics is pinned to its single level. */
export function gardenStartingPointLevels(edition: GardenEdition): readonly Points[] {
  return edition.pointLevels;
}
