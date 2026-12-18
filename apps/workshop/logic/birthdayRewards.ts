import type { VariantId, WorkshopProgress } from '../core/types';
import { BIRTHDAY_STORIES, type BirthdayState } from './birthday';

export type BirthdayLooks = Partial<Record<VariantId, string>>;

export function earnedBirthdayStories(state?: BirthdayState) {
  const completed = new Set(state?.completedStoryIds);
  return BIRTHDAY_STORIES.filter(({ id }) => completed.has(id));
}

export function normalizeBirthdayRewards(state: BirthdayState, looks: unknown, background: unknown):
  Pick<WorkshopProgress, 'faeryBirthdayLooks' | 'faeryBirthdayBackground'> {
  const stories = earnedBirthdayStories(state);
  const saved = looks && typeof looks === 'object' ? looks as Record<string, unknown> : {};
  const equipped: BirthdayLooks = {};
  for (const { id, reward } of stories) {
    if (saved[reward.parentVariantId] === id) equipped[reward.parentVariantId] = id;
  }
  return {
    ...(Object.keys(equipped).length ? { faeryBirthdayLooks: equipped } : {}),
    ...(typeof background === 'string' && stories.some(({ id }) => id === background)
      ? { faeryBirthdayBackground: background } : {}),
  };
}
