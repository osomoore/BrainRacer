import { expect, test } from '@playwright/test';
import { installGamepadMock, tapPad } from './gamepadMock';

const tile = (page: import('@playwright/test').Page, id: string) => page.locator(`.tile[data-game="${id}"]`);

test('launcher shows both games and opens them with the keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(tile(page, 'racer')).toBeVisible();
  await expect(tile(page, 'workshop')).toBeVisible();
  await expect(tile(page, 'racer')).toHaveClass(/sel/);

  await page.keyboard.press('ArrowRight');
  await expect(tile(page, 'workshop')).toHaveClass(/sel/);
  await page.keyboard.press('Enter');
  await page.waitForURL(/workshop\.html/);
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title', null, { timeout: 30_000 });

  await page.keyboard.press('Escape');
  await page.waitForURL((u) => !/workshop\.html/.test(u.pathname));
  await expect(tile(page, 'workshop')).toHaveClass(/sel/);

  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await page.waitForURL(/racer\.html/);
});

test('backspace on the racer title returns to the launcher', async ({ page }) => {
  await page.goto('/racer.html');
  await page.waitForFunction(() => (window as any).__game?.scene.isActive('Title'), null, { timeout: 30_000 });
  await page.keyboard.press('Backspace');
  await expect(tile(page, 'racer')).toBeVisible({ timeout: 10_000 });
});

test('query strings on the root forward to Brain Racer', async ({ page }) => {
  await page.goto('/?race=1');
  await page.waitForURL(/racer\.html\?race=1/);
});

test('the invisible JBQ Garden tile opens with a mouse click', async ({ page }) => {
  await page.goto('/');
  const garden = tile(page, 'garden');
  await expect(garden).toHaveCSS('opacity', '0');
  await expect(garden).toHaveCSS('border-top-width', '0px');
  await garden.click();
  await expect(page).toHaveURL(/garden\.html/);
});

test('a controller can select and open the invisible JBQ Garden tile', async ({ page }) => {
  await installGamepadMock(page, 1);
  await page.goto('/');
  for (const id of ['workshop', 'world', 'stunt', 'garden']) {
    await tapPad(page, 0, 15);
    await expect(tile(page, id)).toHaveClass(/\bsel\b/);
  }
  await expect(tile(page, 'garden')).toHaveCSS('opacity', '0');
  await expect(page.locator('.prompt')).toBeHidden();
  await tapPad(page, 0, 0);
  await expect(page).toHaveURL(/garden\.html/);
});
