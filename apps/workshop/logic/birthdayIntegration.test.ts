import { expect, it } from 'vitest';
import { FAERY_CATALOG as catalog } from '../content/faery/catalog';
import { newProgress, purchase, recordFail, recordWin } from './board';
import { makeFunRunChallenge } from './practice';
import { normalizeProgress } from './save';
import { earnedBirthdayAppearances } from './birthdayRewards';
import { createBirthdayState } from './birthday';
import { FAERY_CHALLENGE_RULES_VERSION } from '../config';

it('records ordinary wins and assigns a birthday after the third even before gear is ready', () => {
  let progress = {
    ...newProgress(catalog),
    wallet: 500,
    bought: ['wand.dazzle', 'wings.butterfly', 'lantern.starlight'],
  };
  for (let i = 1; i <= 3; i++) {
    const id = 'birthday-fixture-' + i;
    const challenge = makeFunRunChallenge(catalog, id, i, 1);
    progress = { ...progress, active: [id], challenges: { ...progress.challenges, [id]: challenge } };
    const failed = recordFail(progress, id);
    expect(failed.birthday).toEqual(progress.birthday);
    const win = recordWin(catalog, failed, id, progress.model, Date.now());
    expect(win.firstWin).toBe(true);
    progress = win.progress;
    expect(progress.birthday).toMatchObject({ ordinaryWinsToday: i, assignedStoryId: i < 3 ? null : expect.any(String) });
  }
  const legacy = normalizeProgress(catalog, { ...progress, birthday: undefined });
  expect(legacy?.birthday).toMatchObject({ ordinaryWinsToday: 3, assignedStoryId: null });
  const bought = purchase(catalog, progress, 'wand', 'wand.enlarge');
  expect(bought.status).toBe('bought');
  expect(bought.progress.birthday).toMatchObject({
    ordinaryWinsToday: 3, assignedStoryId: progress.birthday?.assignedStoryId,
  });
});

it('keeps a chosen room background across a save round trip', () => {
  // `faeryBirthdayBackground` holds either a birthday scene or an earned room. It used to be validated against
  // birthday stories alone, so picking a room appeared to work and then vanished on the very next load.
  const progress = newProgress(catalog, undefined, 2);
  const rooms = { unlocked: ['misty-falls'], progress: 3, seen: 1 };

  const keep = (background: string) =>
    normalizeProgress(catalog, { ...progress, faeryRooms: rooms, faeryBirthdayBackground: background })!;
  const kept = keep('misty-falls');
  expect(kept.faeryBirthdayBackground).toBe('misty-falls');
  expect(kept.faeryRooms).toEqual(rooms);

  // The free starting room is always a legitimate choice, earned or not.
  expect(keep('lantern-bridge').faeryBirthdayBackground).toBe('lantern-bridge');

  // A room the profile has NOT earned is still refused, as is a background that is neither room nor story.
  expect(keep('snow-lanterns').faeryBirthdayBackground).toBeUndefined();
  expect(keep('not-a-place').faeryBirthdayBackground).toBeUndefined();
});

it('keeps an earned retired appearance while offering the new reward appearance', () => {
  const progress = newProgress(catalog);
  const { legacyAppearanceStoryIds: _legacy, ...oldBirthday } = createBirthdayState();
  const restored = normalizeProgress(catalog, {
    ...progress, rulesVersion: FAERY_CHALLENGE_RULES_VERSION - 1,
    birthday: { ...oldBirthday, completedStoryIds: ['beauty-beast'], assignedStoryId: 'cinderella' },
    faeryBirthdayLooks: { 'clothes.ballGown': 'beauty-beast' },
  })!;
  expect(restored.birthday?.assignedStoryId).toBe('cinderella');
  expect(restored.faeryBirthdayLooks).toEqual({ 'clothes.ballGown': 'beauty-beast:legacy' });
  expect(earnedBirthdayAppearances(restored.birthday)).toEqual([
    { id: 'beauty-beast', parent: 'wings.dragonfly', label: 'Gilded Rose Dragonfly Wings' },
    { id: 'beauty-beast:legacy', parent: 'clothes.ballGown', label: 'Golden Rose Gown' },
  ]);
});
