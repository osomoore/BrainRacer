import { expect, test } from '@playwright/test';
import { seedProfiles } from './profiles';

test('Number Ranch title opens the public Horse Catalog from its keyboard shortcut', async ({ page }) => {
  await page.goto('/numberranch.html?mobile=0');
  await page.waitForFunction(() => (window as Window & {
    __numberranch?: { scene: { isActive: (key: string) => boolean } };
  }).__numberranch?.scene.isActive('Title'));

  await page.keyboard.press('2');
  await expect(page).toHaveURL(/[?&]mode=catalog(?:&|$)/);
  await expect(page.getByRole('heading', { name: 'Number Ranch horse catalog' })).toBeVisible();
});

test('online catalog only shows horses in the selected rider’s stable', async ({ page }) => {
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await page.addInitScript(() => {
    const stats = { speed: 10, acceleration: 12, turning: 12, stamina: 12 };
    const mount = (number: number) => ({
      id: `mount-${number}`, number, seed: number, lookId: number, stats, maxStats: stats, training: 0, trainingDistance: 0,
    });
    localStorage.setItem('hub.numberranch.town.v1', JSON.stringify({
      p1: { score: 0, points: 0, stable: [mount(59), mount(100)], mountId: null, gear: {}, equipped: {}, pending: [], nextId: 3 },
      p2: { score: 0, points: 0, stable: [], mountId: null, gear: {}, equipped: {}, pending: [], nextId: 1 },
    }));
  });
  // The existing developer bookmark falls back to the collected-only catalog in production.
  await page.goto('/numberranch.html?dev=HorseCatalog&horse=58&view=still');
  await expect(page.getByRole('heading', { name: '59. Norwegian Fjord' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'All 100 horses in profile' })).toHaveCount(0);
  const still = page.getByRole('img', { name: 'Norwegian Fjord in side profile' });
  await expect(still).toBeVisible();
  await expect.poll(() => still.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(768);
  await expect(page.getByRole('link', { name: 'Download profile PNG' })).toHaveAttribute('download', 'horse-059.png');

  const choice = page.getByRole('combobox', { name: 'Horse', exact: true });
  await expect(choice.getByRole('option')).toHaveText(['59. Norwegian Fjord', '100. Golden Akhal-Teke']);
  await choice.selectOption('100');
  await expect(page.getByRole('img', { name: 'Golden Akhal-Teke in side profile' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download profile PNG' })).toHaveAttribute('download', 'horse-100.png');

  await page.getByRole('combobox', { name: 'Rider' }).selectOption('p2');
  await expect(page.getByText('Keep a horse in Town to see it here.')).toBeVisible();
  await expect(page.getByRole('img', { name: /in side profile/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to Number Ranch' }).click();
  await expect(page).toHaveURL(/numberranch\.html$/);
});
