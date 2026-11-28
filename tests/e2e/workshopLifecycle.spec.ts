import { expect, test } from '@playwright/test';

test('Workshop pauses its scenes and frame loop while hidden, then resumes them', async ({ page }) => {
  await page.goto('/workshop.html?mobile=0');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title', null, { timeout: 30_000 });

  const active = await page.evaluate(() => {
    const ws = (window as any).__ws;
    const scenes = ws.game.scene.getScenes(true).map((scene: any) => scene.scene.key);
    return { scenes, loopRunning: ws.game.loop.running };
  });
  expect(active.scenes).toContain('title');
  expect(active.loopRunning).toBe(true);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => (window as any).__ws.game.loop.running)).toBe(false);
  const pausedFrame = await page.evaluate(() => (window as any).__ws.game.loop.frame);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => (window as any).__ws.game.loop.frame)).toBe(pausedFrame);
  const paused = await page.evaluate((keys) => {
    const ws = (window as any).__ws;
    return keys.every((key: string) => ws.game.scene.isPaused(key));
  }, active.scenes);
  expect(paused).toBe(true);

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => page.evaluate(() => (window as any).__ws.game.loop.running)).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__ws.game.scene.isActive('title'))).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__ws.game.loop.frame)).toBeGreaterThan(pausedFrame);
  expect(await page.evaluate(() => (window as any).__ws.state().scene)).toBe('title');
});

test('web F9 opens admin directly without the store parental dialog', async ({ page }) => {
  await page.goto('/workshop.html?mobile=0');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title', null, { timeout: 30_000 });
  await page.keyboard.press('F9');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.state().adminOpen)).toBe(true);
  await expect(page.getByRole('dialog', { name: 'Grown-ups only' })).toHaveCount(0);
});
