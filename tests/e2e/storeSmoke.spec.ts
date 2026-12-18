import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { workshopName } from '../../shared/brand';

test('store build opens the Workshop title at 1920x1080 with local assets only', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const badResponses: string[] = [];
  const outsideRequests: string[] = [];
  const consoleErrors: string[] = [];
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith('http') && new URL(url).origin !== origin) {
      outsideRequests.push(url);
      await route.abort();
      return;
    }
    await route.continue();
  });
  page.on('response', response => {
    if (response.status() < 200 || response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`);
    const url = new URL(response.url());
    if (url.origin === origin) {
      const pathname = decodeURIComponent(url.pathname);
      const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const file = resolve('dist-store', relative);
      const root = resolve('dist-store') + sep;
      if (!file.startsWith(root)) {
        badResponses.push(`path escaped store output: ${response.url()}`);
      } else if (!existsSync(file)) {
        badResponses.push(`response has no matching dist-store file: ${response.url()}`);
      }
    }
  });
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', error => consoleErrors.push(error.message));
  await page.addInitScript(() => {
    const drawnText: string[] = [];
    (window as any).__storeSmokeDrawnText = drawnText;
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
      drawnText.push(String(text));
      return maxWidth === undefined ? original.call(this, text, x, y) : original.call(this, text, x, y, maxWidth);
    };
  });

  await page.goto('/?dev=DoesNotExist&from=world&syncfake=1', { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(workshopName);
  expect(await page.locator('link[rel="manifest"]').count()).toBe(0);
  expect(await page.evaluate(() => ['__ws', '__game', '__race', '__challenge'].filter(key => key in window))).toEqual([]);
  await expect.poll(() => page.evaluate(name => (window as any).__storeSmokeDrawnText.includes(name), workshopName)).toBe(true);
  const drawnText = await page.evaluate(() => (window as any).__storeSmokeDrawnText as string[]);
  expect(drawnText.some(text => text.startsWith('Build '))).toBe(true);
  expect(drawnText.some(text => text.includes(' · store'))).toBe(true);
  expect(drawnText.some(text => text.includes('(Beta)'))).toBe(false);
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();

  expect(outsideRequests).toEqual([]);
  expect(badResponses).toEqual([]);
  expect(consoleErrors).toEqual([]);

  // The store host owns exit behavior; Escape must not break the idle screen.
  const titleURL = page.url();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(titleURL);
  await expect(canvas).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(badResponses).toEqual([]);
  expect(outsideRequests).toEqual([]);
});

test('store settings gate fits its last button in a short window', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 390 });
  await page.goto('/');
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const gate = page.getByRole('dialog', { name: 'Grown-ups only' });
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 1845 / 1920, box.y + box.height * 75 / 1080);
    await expect(gate).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 15_000 });
  const cancel = gate.getByRole('button', { name: 'Cancel' });
  await expect(cancel).toBeInViewport({ ratio: 1 });
  await cancel.click();
  await expect(gate).toBeHidden();
});
