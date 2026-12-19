import type { Challenge, Leveled, LeveledPhrases, ReadingLevel } from '../core/types';

export const PHRASE_WORD_LIMIT: Record<ReadingLevel, number> = { 1: 5, 2: 8, 3: 12 };
/** Story lines on cards (two short sentences are fine). */
export const STORY_WORD_LIMIT: Record<ReadingLevel, number> = { 1: 12, 2: 12, 3: 14 };
/** Failure lines after the part names are filled in. */
export const FAIL_WORD_LIMIT: Record<ReadingLevel, number> = { 1: 14, 2: 14, 3: 16 };
export const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

export function readingLines(bank: LeveledPhrases | undefined, reading: ReadingLevel): readonly string[] | undefined {
  const lines = bank?.[reading];
  return lines?.length ? lines : undefined;
}

export const readingText = (text: Leveled, reading: ReadingLevel): string => text[reading];

export const challengeTitle = (challenge: Challenge, reading: ReadingLevel): string =>
  reading === 1 ? challenge.starterTitle ?? challenge.title : challenge.title;


export const STARTER_HINT = ['Check {aspect}.', 'Go to {aspect}.'] as const;
export const STARTER_PART = 'Get {part}.';
export const STARTER_SHORT_FIX = 'Get {parts}.';
export const STARTER_FAIL = 'Put on {parts}.';
export const STARTER_TEST_TITLE = 'Fun Run';

export const STARTER_RESULTS = {
  win: 'You did it!',
  fail: 'It did not pass.',
  retry: 'Test it!',
  board: 'Pick a Test',
  shop: 'Back to Shop',
  lab: 'Back to Lab',
  faery: 'Return',
} as const;
