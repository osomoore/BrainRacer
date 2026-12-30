import { expect, test } from '@playwright/test';
import { installGamepadMock, setPad } from './gamepadMock';

const tile = (page: import('@playwright/test').Page, id: string) => page.locator(`.tile[data-game="${id}"]`);
const frames = (page: import('@playwright/test').Page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
/** Press and release, each seen by the page's own frame loop however slow the machine is. */
async function tapPad(page: import('@playwright/test').Page, index: number, button: number): Promise<void> {
  // A pad first seen with a button already held is ignored, so let the loop see it released.
  await frames(page);
  await setPad(page, index, { buttons: { [button]: 1 } });
  // A confirm leaves the page, which ends these calls early.
  await frames(page).catch(() => {});
  await setPad(page, index, { buttons: { [button]: 0 } }).catch(() => {});
  await frames(page).catch(() => {});
}

test('launcher shows the games and opens them with the keyboard', async ({ page }) => {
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

test('the invisible JBQ Garden tile sits in the bottom-left corner and no tiles overlap', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.tile')).toHaveCount(7);
  const boxes = await page.locator('.tile, .lbtn').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { name: (el as HTMLElement).dataset.game ?? el.textContent, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  }));
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      expect(apart, `${a.name} overlaps ${b.name}`).toBe(true);
    }
  }
  const garden = boxes.find((b) => b.name === 'garden')!;
  expect(garden.left).toBeCloseTo(0, 0);
  expect(garden.bottom).toBeCloseTo(900, 0);
  // 188 x 200 stage pixels, scaled to the 1600 x 900 test window.
  expect(garden.right - garden.left).toBeGreaterThan(150);
  expect(garden.bottom - garden.top).toBeGreaterThan(160);
});

test('the keyboard reaches and opens the invisible JBQ Garden tile', async ({ page }) => {
  await page.goto('/');
  for (const key of ['ArrowDown', 'ArrowDown']) await page.keyboard.press(key);
  await expect(tile(page, 'garden')).toHaveClass(/\bsel\b/);
  await expect(tile(page, 'garden')).toHaveCSS('opacity', '0');
  await expect(page.locator('.play:visible')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.lbtn.sel')).toHaveText('Build info');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await page.waitForURL(/garden\.html/);

  // Coming back after the garden still shows a highlight: the first game.
  await page.goto('/');
  await expect(tile(page, 'racer')).toHaveClass(/\bsel\b/);
});

test('a controller can select and open the invisible JBQ Garden tile', async ({ page }) => {
  await installGamepadMock(page, 1);
  await page.goto('/');
  await tapPad(page, 0, 13);
  await expect(tile(page, 'stunt')).toHaveClass(/\bsel\b/);
  await tapPad(page, 0, 13);
  await expect(tile(page, 'garden')).toHaveClass(/\bsel\b/);
  await expect(tile(page, 'garden')).toHaveCSS('opacity', '0');
  await expect(page.locator('.play:visible')).toHaveCount(0);
  await tapPad(page, 0, 0);
  await expect(page).toHaveURL(/garden\.html/);
});

test('a controller opens Dinosaur Escape and More Games comes back', async ({ page }) => {
  await installGamepadMock(page, 1);
  await page.goto('/');
  for (const button of [15, 15, 13]) await tapPad(page, 0, button);
  await expect(tile(page, 'dinoescape')).toHaveClass(/\bsel\b/);
  await expect(tile(page, 'dinoescape').locator('.play')).toBeVisible();
  await tapPad(page, 0, 0);
  await page.waitForURL(/dinosaur-escape\/index\.html/);

  const more = page.getByText('More Games', { exact: false });
  await expect(more).toBeVisible({ timeout: 30_000 });
  // New Game, Settings, More Games.
  await page.waitForTimeout(1000);
  await tapPad(page, 0, 13);
  await tapPad(page, 0, 13);
  await tapPad(page, 0, 0);
  await page.waitForURL((u) => !/dinosaur-escape/.test(u.pathname));
  await expect(tile(page, 'dinoescape')).toHaveClass(/\bsel\b/);
});
