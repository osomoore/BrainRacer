import type { LeveledPhrases, SuccessPhrases } from '../core/types';

type Row = readonly [starter: string, medium: string, hard: string];
type Endings = readonly [string, string];

export function qualityRows(a: Row, b: Row): LeveledPhrases {
  return { 1: [a[0], b[0]], 2: [a[1], b[1]], 3: [a[2], b[2]] };
}

/** Two named sentence endings and two quality sentences per reading level. */
export function success(starter: readonly string[], named: Endings, a: Row, b: Row, hard: Endings = named): SuccessPhrases {
  return { named: { 1: starter, 2: named, 3: hard }, quality: qualityRows(a, b) };
}
