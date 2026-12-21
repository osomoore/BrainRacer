import { expect, test } from '@playwright/test';
import { PASTURE_VIEW } from '../../apps/numberranch/config';
import type { Mount, TownProgress } from '../../apps/numberranch/logic/progression';
import { seedProfiles } from './profiles';

test.use({ actionTimeout: 12_000 });

function mount(id: number, number: number, training = 0): Mount {
  return { id: `mount-${id}`, number, seed: id, lookId: id, training, trainingDistance: 0,
    stats: { speed: 7, acceleration: 6, turning: 8, stamina: 7 },
    maxStats: { speed: 12, acceleration: 12, turning: 13, stamina: 14 } };
}

test('on a phone, keep one trip horse and persist training, riding and upgraded gear', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
  });
  try {
    const page = await context.newPage();
    await seedProfiles(page, { names: ['Robin'] });
    const profile: TownProgress = {
      score: 30, points: 30, stable: [mount(1, 9, 1)], mountId: null,
      gear: {}, equipped: {}, pending: [[mount(2, 2), mount(3, 3), mount(4, 5)]], nextId: 5,
    };
    await page.addInitScript(saved => {
      const key = 'hub.numberranch.town.v1';
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ p1: saved }));
      localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 7, herdSize: 25 }));
    }, profile);
    await page.goto('/numberranch.html?mobile=1');
    await page.waitForFunction(() => (window as Window & {
      __numberranch?: { scene: { isActive: (key: string) => boolean } };
    }).__numberranch?.scene.isActive('Title'));
    await page.touchscreen.tap(140, 140);
    await page.touchscreen.tap(140, 140);
    const pasture = page.locator('.nr-world');
    await expect(pasture).toBeVisible();
    await expect(page.locator('.nr-notice')).toBeHidden();
    const field = (await pasture.boundingBox())!;
    // Tap the clear ground northwest of town in this seed, away from the nearby herd.
    const pixelsPerUnit = field.height / (PASTURE_VIEW.units * PASTURE_VIEW.zoomAtRest);
    await page.touchscreen.tap(field.x + field.width / 2 + 460 * pixelsPerUnit,
      field.y + field.height / 2 - 65 * pixelsPerUnit);
    await page.getByRole('button', { name: 'Town for Robin' }).tap({ timeout: 12000 });
    const panel = page.getByRole('region', { name: 'Robin town' });
    await expect(panel.getByRole('button', { name: 'Keep horse' })).toHaveCount(3);
    const answer = panel.locator('article').filter({ has: page.getByRole('heading', { name: '#5 Sorrel', exact: true }) });
    await answer.getByRole('button', { name: 'Keep horse' }).tap();
    await panel.getByRole('button', { name: 'Trip picks' }).tap();
    await expect(panel.getByRole('button', { name: 'Keep horse' })).toHaveCount(0);

    await panel.getByRole('button', { name: 'Stable', exact: true }).tap();
    await expect(panel.getByRole('heading', { name: '#5 Sorrel', exact: true })).toBeVisible();
    const trained = panel.locator('article').filter({ has: page.getByRole('heading', { name: '#9 Steel Gray', exact: true }) });
    await trained.getByRole('button', { name: 'Inspect' }).tap();
    await panel.getByRole('button', { name: 'Ride this horse' }).tap();
    const train = panel.getByRole('button', { name: /Train Speed/i });
    await train.tap();
    await expect(train).toBeDisabled();

    await panel.getByRole('button', { name: 'Collection Book' }).tap();
    await expect(panel.getByText('2 / 100 collected')).toBeVisible();
    const owned = panel.locator('article').filter({ has: page.getByRole('heading', { name: '#5 Sorrel', exact: true }) });
    const unowned = panel.locator('article').filter({ has: page.getByRole('heading', { name: 'Brown', exact: true }) });
    await expect(owned.locator('.nr-town-book-portrait')).toHaveAttribute('src', /^data:image\/png/);
    await expect(unowned.locator('.nr-town-book-outline')).toHaveAttribute('src', /^data:image\/png/);
    await expect(unowned.locator('p')).toHaveCount(0);
    const pixelCounts = await panel.locator('.nr-town-book-portrait, img.nr-town-book-outline').evaluateAll(async images => {
      const canvas = document.createElement('canvas');
      const paint = canvas.getContext('2d')!;
      const result: { owned: boolean; black: number; tinted: number }[] = [];
      for (const node of images) {
        const image = node as HTMLImageElement;
        await image.decode();
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        paint.drawImage(image, 0, 0);
        const pixels = paint.getImageData(0, 0, canvas.width, canvas.height).data;
        let black = 0;
        let tinted = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 3] === 0) continue;
          if (pixels[i] || pixels[i + 1] || pixels[i + 2]) tinted++;
          else black++;
        }
        result.push({ owned: image.classList.contains('nr-town-book-portrait'), black, tinted });
      }
      return result;
    });
    expect(pixelCounts.some(entry => entry.owned && entry.tinted > 0)).toBe(true);
    expect(pixelCounts.filter(entry => !entry.owned).every(entry => entry.black > 0 && entry.tinted === 0)).toBe(true);
    await panel.getByRole('button', { name: 'Next page' }).tap();
    await expect(panel.getByText('Page 2 of 10')).toBeVisible();

    await panel.getByRole('button', { name: 'Outfitters', exact: true }).tap();
    const saddle = panel.locator('article').filter({ has: page.getByRole('heading', { name: /Trail saddle/i }) });
    await saddle.getByRole('button', { name: /Buy/ }).tap();
    await saddle.getByRole('button', { name: /Upgrade/ }).tap();
    await expect(saddle.getByText(/Level 2/)).toBeVisible();
    const blanket = panel.locator('article').filter({ has: page.getByRole('heading', { name: /Blue blanket/i }) });
    await blanket.getByRole('button', { name: /Buy/ }).tap();

    await page.reload();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hub.numberranch.town.v1')!).p1 as TownProgress);
    expect(saved.score).toBe(30);
    expect(saved.points).toBe(13);
    expect(saved.stable.map(horse => horse.number)).toEqual([9, 5]);
    expect(saved.pending).toEqual([]);
    expect(saved.mountId).toBe('mount-1');
    expect(saved.stable[0].stats.speed).toBe(20);
    expect(saved.stable[0].bonuses?.speed).toBe(1);
    expect(saved.gear['trail-saddle']).toBe(2);
    expect(saved.equipped.blanket).toBe('blue-blanket');
  } finally {
    await context.close();
  }
});
