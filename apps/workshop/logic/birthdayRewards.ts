import type { VariantId, WorkshopProgress } from '../core/types';
import { BIRTHDAY_STORIES, type BirthdayState } from './birthday';
import { availableRoomScenes, type FaeryRooms } from './roomScenes';

export type BirthdayLooks = Partial<Record<VariantId, string>>;

export function earnedBirthdayStories(state?: BirthdayState) {
  const completed = new Set(state?.completedStoryIds);
  return BIRTHDAY_STORIES.filter(({ id }) => completed.has(id));
}

const retiredAppearances: Readonly<Record<string, { parent: VariantId; label: string }>> = {
  'beauty-beast': { parent: 'clothes.ballGown', label: 'Golden Rose Gown' },
  thumbelina: { parent: 'wings.butterfly', label: 'Rainbow Blossom Wings' },
};

export function earnedBirthdayAppearances(state?: BirthdayState) {
  return earnedBirthdayStories(state).flatMap(({ id, reward }) => {
    const current = { id, parent: reward.parentVariantId, label: reward.appearanceName };
    const legacy = state?.legacyAppearanceStoryIds?.includes(id) && retiredAppearances[id];
    return legacy ? [current, { id: id + ':legacy', ...legacy }] : [current];
  });
}

/**
 * `background` holds EITHER a birthday story's scene or a painted room earned on the win bar - the two id sets
 * are disjoint, so one saved field covers both. `rooms` must be passed so a room the profile owns survives the
 * round trip: validating against birthday stories alone silently dropped every room choice on the next load.
 */
export function normalizeBirthdayRewards(state: BirthdayState | undefined, looks: unknown, background: unknown, rooms?: FaeryRooms):
  Pick<WorkshopProgress, 'faeryBirthdayLooks' | 'faeryBirthdayBackground'> {
  const stories = earnedBirthdayStories(state);
  const ownsRoom = typeof background === 'string' && availableRoomScenes(rooms).includes(background as never);
  const saved = looks && typeof looks === 'object' ? looks as Record<string, unknown> : {};
  const equipped: BirthdayLooks = {};
  for (const { id, parent } of earnedBirthdayAppearances(state)) {
    if (saved[parent] === id || (id.endsWith(':legacy') && saved[parent] === id.slice(0, -7))) equipped[parent] = id;
  }
  return {
    ...(Object.keys(equipped).length ? { faeryBirthdayLooks: equipped } : {}),
    ...(typeof background === 'string' && (ownsRoom || stories.some(({ id }) => id === background))
      ? { faeryBirthdayBackground: background } : {}),
  };
}
