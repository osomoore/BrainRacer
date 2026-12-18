import { expect, it } from 'vitest';
import { FAERY_CATALOG as catalog } from '../content/faery/catalog';
import { newProgress, purchase, recordFail, recordWin } from './board';
import { makeFunRunChallenge } from './practice';
import { normalizeProgress } from './save';

it('records only ordinary wins and assigns the birthday as soon as the needed part is bought', () => {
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
    expect(progress.birthday).toMatchObject({ ordinaryWinsToday: i, assignedStoryId: null });
  }
  const legacy = normalizeProgress(catalog, { ...progress, birthday: undefined });
  expect(legacy?.birthday).toMatchObject({ ordinaryWinsToday: 3, assignedStoryId: null });
  const bought = purchase(catalog, progress, 'wand', 'wand.enlarge');
  expect(bought.status).toBe('bought');
  expect(bought.progress.birthday).toMatchObject({
    ordinaryWinsToday: 3, assignedStoryId: 'cinderella', announcementPendingStoryId: 'cinderella',
  });
});
