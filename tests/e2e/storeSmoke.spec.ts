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

test('store settings gate fits a short window without dynamic viewport units', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 390 });
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...args: [string] | [string, string]) => {
      if (args[0] === 'height' && args[1] === '1dvh') return false;
      return args.length === 1 ? supports(args[0]) : supports(args[0], args[1]);
    };
  });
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
  expect(await cancel.evaluate(button => button.style.minHeight)).toContain('9vh');
  await expect(cancel).toHaveCSS('min-height', '44px');
  await cancel.click();
  await expect(gate).toBeHidden();
});

for (const viewport of [{ width: 1024, height: 640 }, { width: 844, height: 390 }]) {
  test.describe(`store touch at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('creates and reopens a profile with older WebView APIs', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        // Amazon's Chromium 87 WebView lacks these built-ins.
        Reflect.deleteProperty(Object, 'hasOwn');
        Reflect.deleteProperty(Array.prototype, 'at');
        const labels = new Set<string>();
        Object.defineProperty(window, '__storeDrawnLabels', { value: labels });
        const fillText = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth?) {
          labels.add(text);
          if (maxWidth === undefined) fillText.call(this, text, x, y);
          else fillText.call(this, text, x, y, maxWidth);
        };
      });
      const drawn = (label: string) => expect.poll(() => page.evaluate(
        text => (window as Window & { __storeDrawnLabels?: Set<string> }).__storeDrawnLabels?.has(text), label,
      ), { message: `Canvas draws "${label}"`, timeout: 15_000 }).toBe(true);
      const tap = async (x: number, y: number) => {
        const canvas = page.locator('canvas').first();
        await expect(canvas).toBeVisible();
        const box = (await canvas.boundingBox())!;
        await page.touchscreen.tap(box.x + x * box.width / 1920, box.y + y * box.height / 1080);
      };

      await page.goto('/');
      await drawn('Tap to play');
      await tap(960, 615);
      await drawn('+ New');
      await tap(960, 560);
      await drawn("WHAT'S YOUR NAME?");
      // Letter grid: S, A, M, Done.
      await tap(1088, 642);
      await tap(576, 386);
      await tap(1216, 514);
      await tap(1216, 898);
      await drawn('New Reader');
      await tap(400, 560);
      await drawn('Welcome, builder!');
      await tap(960, 886);
      await drawn('Where do you want to work?');
      await drawn('Faery Tale');

      await page.reload();
      await drawn('Tap to play');
      await tap(960, 615);
      await drawn('Sam');
      await tap(765, 560);
      await drawn('Where do you want to work?');
      const saves = await page.evaluate(() => Object.values(JSON.parse(
        localStorage.getItem('workshop.players.v1') ?? '{}',
      )));
      expect(saves).toEqual([expect.objectContaining({ reading: 1, welcomeSeen: true })]);
      expect(errors).toEqual([]);
    });
  });
}
