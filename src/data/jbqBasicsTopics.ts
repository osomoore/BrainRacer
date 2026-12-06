/**
 * JBQ Basics editions for the Garden: eight biblically themed regions over the
 * 10-point questions, with the Easy/Medium/Hard tiers that pick each question's
 * plant. Basics 2027 studies Q145-288, Basics 2028 studies Q1-144, so every
 * 10-point question belongs to exactly one edition.
 *
 * Plant tiers (reviewed with the user, 2026-12-06):
 *   Easy   -> flowers, short straightforward answers (<= `easyMaxWords` words)
 *   Medium -> bushes, longer answers and lists
 *   Hard   -> trees, every quotation question, plus the single longest-answer
 *             question in any region that has no quotation, so each region has
 *             at least one tree.
 * The official 10-point value of every question is unaffected by its tier.
 */
export type JbqBasicsEditionId = 'basics-2027' | 'basics-2028';
export type JbqDifficulty = 'easy' | 'medium' | 'hard';

export interface JbqBasicsRegion {
  /** Stable save key. Shared spellings with the regular JBQ topics are intentional. */
  id: string;
  label: string;
  /** Inclusive, ascending question numbers. */
  ids: readonly number[];
  /** Easy/Medium cutoff in answer words; defaults to JBQ_BASICS_EASY_MAX_WORDS. */
  easyMaxWords?: number;
}

/** Answer-word cutoff between Easy (flowers) and Medium (bushes). */
export const JBQ_BASICS_EASY_MAX_WORDS = 4;

export const JBQ_BASICS_EDITION_IDS: readonly JbqBasicsEditionId[] = ['basics-2027', 'basics-2028'];

export const JBQ_BASICS_EDITION_LABELS: Record<JbqBasicsEditionId, string> = {
  'basics-2027': 'JBQ Basics 2027',
  'basics-2028': 'JBQ Basics 2028',
};

/** Inclusive question range each edition studies. */
export const JBQ_BASICS_QUESTION_RANGE: Record<JbqBasicsEditionId, readonly [number, number]> = {
  'basics-2027': [145, 288],
  'basics-2028': [1, 144],
};

const span = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const ids = (...parts: Array<number | readonly [number, number]>): readonly number[] =>
  parts.flatMap(part => (typeof part === 'number' ? [part] : span(part[0], part[1])));

export const JBQ_BASICS_REGIONS: Record<JbqBasicsEditionId, readonly JbqBasicsRegion[]> = {
  'basics-2028': [
    { id: 'bible_and_its_books', label: 'The Bible and Its Books', ids: ids([1, 10], [12, 23]) },
    { id: 'creation_and_the_early_world', label: 'Creation and the Early World', ids: ids(11, [24, 39]) },
    { id: 'abraham_and_isaac', label: 'Abraham and Isaac', ids: ids([40, 52]) },
    { id: 'jacob_and_joseph', label: 'Jacob and Joseph', ids: ids([53, 68]) },
    { id: 'moses_and_the_exodus', label: 'Moses and the Exodus', ids: ids([69, 84]) },
    { id: 'commandments_and_worship', label: 'The Commandments and Worship', ids: ids([85, 100], 128) },
    { id: 'wilderness_to_the_promised_land', label: 'Wilderness to the Promised Land', ids: ids([101, 120]) },
    { id: 'judges_and_kings', label: 'Judges and Kings', ids: ids([121, 127], [129, 144]) },
  ],
  'basics-2027': [
    { id: 'kings_and_prophets', label: 'Kings and Prophets', ids: ids([145, 168]) },
    { id: 'jesus_birth_and_the_disciples', label: 'Jesus’ Birth and the Disciples', ids: ids([169, 186], [188, 192]) },
    { id: 'jesus_teachings_and_miracles', label: 'Jesus’ Teachings and Miracles', ids: ids(187, [193, 210]) },
    { id: 'the_cross_and_the_resurrection', label: 'The Cross and the Resurrection', ids: ids([211, 227]) },
    { id: 'the_early_church', label: 'The Early Church', ids: ids([228, 244]) },
    { id: 'paul_and_the_letters', label: 'Paul and the Letters', ids: ids([245, 253], 268, 269, 271, 272) },
    // Every question here is a doctrine definition with a long answer, so the
    // standard 4-word cutoff would leave the region without a single flower.
    { id: 'salvation_and_doctrine', label: 'Salvation and Doctrine', easyMaxWords: 8, ids: ids([255, 258], 270, [273, 281], [286, 288]) },
    { id: 'christian_living', label: 'Christian Living', ids: ids(254, [259, 267], [282, 285]) },
  ],
};

/** Hand overrides for a question's tier, applied after the computed rule. */
export const JBQ_BASICS_DIFFICULTY_OVERRIDES: Readonly<Record<number, JbqDifficulty>> = {};

const regionIndex = new Map<string, { edition: JbqBasicsEditionId; region: JbqBasicsRegion }>();
for (const edition of JBQ_BASICS_EDITION_IDS) {
  for (const region of JBQ_BASICS_REGIONS[edition]) {
    for (const id of region.ids) regionIndex.set(`${edition}:${id}`, { edition, region });
  }
}

export const JBQ_BASICS_REGION_LABELS: Record<JbqBasicsEditionId, Record<string, string>> = {
  'basics-2027': Object.fromEntries(JBQ_BASICS_REGIONS['basics-2027'].map(r => [r.id, r.label])),
  'basics-2028': Object.fromEntries(JBQ_BASICS_REGIONS['basics-2028'].map(r => [r.id, r.label])),
};

/** The edition that studies this question number, or undefined above Q288. */
export function jbqBasicsEditionOf(id: number): JbqBasicsEditionId | undefined {
  for (const edition of JBQ_BASICS_EDITION_IDS) {
    const [from, to] = JBQ_BASICS_QUESTION_RANGE[edition];
    if (id >= from && id <= to) return edition;
  }
  return undefined;
}

/** Region key for a question within an edition. Throws on a question the edition does not study. */
export function jbqBasicsRegion(edition: JbqBasicsEditionId, id: number): string {
  const found = regionIndex.get(`${edition}:${id}`);
  if (!found) throw new Error(`No ${edition} region for question ${id}`);
  return found.region.id;
}

export function jbqBasicsRegionFor(edition: JbqBasicsEditionId, id: number): JbqBasicsRegion | undefined {
  return regionIndex.get(`${edition}:${id}`)?.region;
}

export const jbqAnswerWordCount = (answer: string): number => answer.trim().split(/\s+/).filter(Boolean).length;

interface DifficultyInput { id: number; type: string; a: string }

/**
 * Tier every Basics question: quotations are hard, as is the longest-answer
 * question in any region with no quotation; the rest split on the region's
 * answer-word cutoff. Deterministic, and independent of row order.
 */
export function jbqBasicsDifficulties(rows: readonly DifficultyInput[]): Map<number, JbqDifficulty> {
  const byId = new Map(rows.map(row => [row.id, row]));
  const out = new Map<number, JbqDifficulty>();
  for (const edition of JBQ_BASICS_EDITION_IDS) {
    for (const region of JBQ_BASICS_REGIONS[edition]) {
      const present = region.ids.filter(id => byId.has(id));
      if (!present.length) continue;
      const hard = new Set(present.filter(id => byId.get(id)!.type === 'quote'));
      if (!hard.size) {
        // Longest answer wins; the lowest id breaks a tie so the pick is stable.
        const topUp = present.slice().sort((a, b) =>
          jbqAnswerWordCount(byId.get(b)!.a) - jbqAnswerWordCount(byId.get(a)!.a) || a - b)[0];
        hard.add(topUp);
      }
      const cutoff = region.easyMaxWords ?? JBQ_BASICS_EASY_MAX_WORDS;
      for (const id of present) {
        const tier: JbqDifficulty = hard.has(id) ? 'hard'
          : jbqAnswerWordCount(byId.get(id)!.a) <= cutoff ? 'easy' : 'medium';
        out.set(id, JBQ_BASICS_DIFFICULTY_OVERRIDES[id] ?? tier);
      }
    }
  }
  return out;
}
