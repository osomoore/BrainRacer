import { expect, test, type Page } from '@playwright/test';
import { seedProfiles } from './profiles';

async function openRooms(page: Page, query: string, split = false): Promise<void> {
  await seedProfiles(page);
  await page.goto(`/workshop.html${query}`);
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title');
  await page.keyboard.press('Space');
  await page.waitForTimeout(180);
  if (split) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(180);
  }
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(
    split ? ['profile', 'profile'] : ['profile'],
  );
  await page.evaluate(() => {
    const { contexts, engine, store } = (window as any).__ws;
    contexts().forEach((ctx: any, i: number) => {
      const profile = `p${i + 1}`;
      store.setPlayer(profile, engine.newPlayerSave(2));
      ctx.setProfile(profile);
      ctx.setWorkshop(i === 0 ? 'faery' : 'dino');
      ctx.go('room');
    });
  });
}

function paintings(page: Page) {
  return page.evaluate(() => (window as any).__ws.contexts().map(({ scene }: any) => {
    const layer = scene.children.getByName('faery-room-painting');
    const image = layer?.list[0];
    return image ? [image.texture.key, image.displayWidth, image.displayHeight] : null;
  }));
}

test('Faery room shows the default painting and removes it on exit', async ({ page }) => {
  await openRooms(page, '');
  await expect.poll(() => paintings(page)).toEqual([['ws:bg:faery-room:lantern-bridge:1024', 1920, 1080]]);
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('pickWorkshop'));
  await expect.poll(() => paintings(page)).toEqual([null]);
});

test('Faery room crops the selected rainy painting in a split pane', async ({ page }) => {
  await openRooms(page, '?faeryScene=rainy-crossing', true);
  await expect.poll(() => paintings(page)).toEqual([['ws:bg:faery-room:rainy-crossing:512', 960, 1080], null]);
});
