import { expect, test } from '@playwright/test';
import { PASTURE_VIEW, WORLD } from '../../apps/numberranch/config';
import type { Mount, TownProgress } from '../../apps/numberranch/logic/progression';
import { TOWN_LAYOUT } from '../../apps/numberranch/logic/townLayout';
import { seedProfiles } from './profiles';

test.use({ actionTimeout: 12_000 });

function mount(id: number, number: number): Mount {
  const stats = { speed: 7, acceleration: 6, turning: 8, stamina: 7 };
  return { id: `mount-${id}`, number, seed: id, lookId: id, training: 0, trainingDistance: 0,
    stats, maxStats: stats, bonuses: { speed: 0, acceleration: 0, turning: 0, stamina: 0 } };
}

test('phone town opens each venue from its street and saves training and outfitting', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
  });
  try {
    const page = await context.newPage();
    await seedProfiles(page, { names: ['Robin'] });
    const profile: TownProgress = {
      score: 30, points: 30, stable: [mount(1, 9), mount(2, 21)], mountId: null,
      gear: {}, equipped: {}, pending: [[mount(3, 2), mount(5, 5), mount(7, 17), mount(6, 21)]], nextId: 7,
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
    const rideBy = async (dx: number, dy: number) => {
      const field = (await pasture.boundingBox())!;
      const pixelsPerUnit = field.height / (PASTURE_VIEW.units * PASTURE_VIEW.zoomAtRest);
      await page.touchscreen.tap(field.x + field.width / 2 + dx * pixelsPerUnit,
        field.y + field.height / 2 + dy * pixelsPerUnit);
    };
    const corral = TOWN_LAYOUT.corral;
    const corralStop = { x: corral.x + 30, y: corral.y + corral.depth / 2 - 105 };
    await rideBy(WORLD.spawnClear + corralStop.x, corralStop.y);

    const panel = page.getByRole('region', { name: 'Robin town' });
    await page.getByRole('button', { name: 'Open Corral', exact: true }).tap();
    await expect(panel.getByRole('heading', { name: /Robin.*Corral/ })).toBeVisible();
    await expect(panel.getByText('Wallet: 33 coins')).toBeVisible();
    await expect(panel.getByText('Score: 30')).toBeVisible();
    await expect(panel.locator('.nr-town-owned-card')).toHaveCount(5);
    const palomino = panel.locator('.nr-town-owned-card').filter({ has: page.getByRole('heading', { name: '#21 Palomino', exact: true }) });
    const quarterHorse = panel.locator('.nr-town-owned-card').filter({ has: page.getByRole('heading', { name: '#17 Quarter Horse', exact: true }) });
    await expect(quarterHorse.getByRole('img', { name: 'Quarter Horse, horse number 17' })).toHaveAttribute('src', /^data:image\/png/);
    await expect(quarterHorse.getByText(/Quarter Horses are known for their versatility/)).toBeVisible();
    await expect(quarterHorse.getByRole('link', { name: /Ohio Quarter Horse Association/ })).toHaveAttribute('href', 'https://www.oqha.com/what-is-a-quarter-horse');
    await expect(panel.getByRole('heading', { name: '#9 Steel Gray', exact: true })).toBeVisible();
    await palomino.getByRole('button', { name: 'Ride #21 Palomino' }).tap();
    await palomino.locator('summary').tap();
    const train = palomino.getByRole('button', { name: /Train Speed/i });
    await train.tap();
    await expect(panel.getByText('Wallet: 27 coins')).toBeVisible();
    await expect(palomino.locator('details')).toHaveAttribute('open', '');

    await panel.getByRole('button', { name: 'Open Collection Book' }).tap();
    await expect(panel.getByText('5 / 100 collected')).toBeVisible();
    await expect(panel.locator('.nr-town-book-card')).toHaveCount(100);
    const owned = panel.locator('article').filter({ has: page.getByRole('heading', { name: '#5 Sorrel', exact: true }) });
    const unowned = panel.locator('article').filter({ has: page.getByRole('heading', { name: '#1 Brown', exact: true }) });
    await owned.scrollIntoViewIfNeeded();
    await expect(owned.locator('.nr-town-book-portrait')).toHaveAttribute('src', /^data:image\/png/);
    await expect(owned.getByText('Speed', { exact: true })).toBeVisible();
    await expect(quarterHorse.getByText(/Quarter Horses are known for their versatility/)).toBeVisible();
    await expect(quarterHorse.getByRole('link', { name: /Ohio Quarter Horse Association/ })).toHaveAttribute('href', 'https://www.oqha.com/what-is-a-quarter-horse');
    await expect(unowned.locator('.nr-town-book-portrait')).toHaveCount(0);
    await expect(unowned.getByText(/Find this horse on the range/)).toBeVisible();
    const lastHorse = panel.getByRole('heading', { name: '#100 Golden Akhal-Teke', exact: true });
    await lastHorse.scrollIntoViewIfNeeded();
    await expect(lastHorse).toBeVisible();

    await panel.getByRole('button', { name: 'Close', exact: true }).tap();
    await expect(panel).toBeHidden();
    await rideBy(TOWN_LAYOUT.outfitter.x - corralStop.x, TOWN_LAYOUT.outfitter.y - corralStop.y);
    await page.getByRole('button', { name: 'Open Outfitter', exact: true }).tap();
    await expect(panel.getByRole('heading', { name: /Robin.*Outfitter/ })).toBeVisible();
    await expect(panel.getByRole('meter', { name: /faster throw/i }).first()).toBeVisible();
    await panel.getByRole('button', { name: /saddles?/i, exact: true }).tap();
    const saddle = panel.locator('article').filter({ has: page.getByRole('heading', { name: /Trail saddle/i }) });
    await saddle.getByRole('button', { name: /Buy/ }).tap();
    await saddle.getByRole('button', { name: /Upgrade/ }).tap();
    await expect(saddle.getByText(/Level 2/)).toBeVisible();
    await panel.getByRole('button', { name: /blankets?/i, exact: true }).tap();
    const blanket = panel.locator('article').filter({ has: page.getByRole('heading', { name: /Blue blanket/i }) });
    await blanket.getByRole('button', { name: /Buy/ }).tap();

    await page.reload();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hub.numberranch.town.v1')!).p1 as TownProgress);
    expect(saved.score).toBe(30);
    expect(saved.points).toBe(10);
    expect(saved.stable.map(horse => horse.number)).toEqual([9, 21, 2, 5, 17]);
    expect(saved.pending).toEqual([]);
    expect(saved.mountId).toBe('mount-2');
    expect(saved.stable[1].bonuses?.speed).toBe(1);
    expect(saved.gear['trail-saddle']).toBe(2);
    expect(saved.equipped.blanket).toBe('blue-blanket');
  } finally {
    await context.close();
  }
});
