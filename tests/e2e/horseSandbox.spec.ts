import { expect, test, type Locator } from '@playwright/test';

async function setRange(control: Locator, value: number) {
  await control.evaluate((element, next) => {
    (element as HTMLInputElement).value = String(next);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('horse lab compares four local models and totals both split-screen passes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /Three|WebGL|Horse Lab/.test(message.text())) errors.push(message.text());
  });
  await page.goto('/horse-sandbox.html');
  await expect(page.locator('#status')).toHaveText('168 tris / horse');
  await expect(page.locator('#metric-calls')).toHaveText('7');

  await page.getByLabel('Two players').check();
  await expect(page.locator('#metric-calls')).toHaveText('14');
  await setRange(page.getByLabel('Wild horses'), 200);
  await setRange(page.getByLabel('Camera angle'), 90);
  await setRange(page.getByLabel('Scenery density'), 0);
  await page.getByLabel('Ground shadows').uncheck();
  await page.getByLabel('Horse labels').uncheck();
  // 202 horses * 168 triangles + 8,192 ground triangles, per viewport.
  await expect(page.locator('#metric-triangles')).toHaveText('84,256');
  await expect(page.locator('#metric-calls')).toHaveText('4');

  await page.getByLabel('Inspect model').check();
  await page.getByLabel('Inspection gait').selectOption('gallop');
  for (const [model, triangles] of [
    ['detail', '300'], ['kernelcad', '620'], ['quaternius', '2,182'], ['low', '168'],
  ]) {
    await page.getByLabel('Geometry model').selectOption(model);
    await expect(page.locator('#status')).toHaveText(triangles + ' tris / horse');
    await expect(page.locator('#metric-triangles')).toHaveText(triangles);
    await expect(page.locator('#metric-calls')).toHaveText('1');
    await expect(page.locator('#metric-geometries')).toHaveText(/\/ 1$/);
  }
  expect(errors).toEqual([]);
});

test('horse lab accepts touch and standard gamepad riding input', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 800, height: 720 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      const states = [0, 0];
      window.addEventListener('message', event => {
        if (event.source === window && event.data?.type === 'sandbox-pad-test') states[1] = event.data.throttle;
      });
      Object.defineProperty(navigator, 'getGamepads', {
        value: () => states.map(throttle => ({
          connected: true, mapping: 'standard', axes: [0, -throttle],
          buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: index === 0 && throttle > 0 })),
        })),
      });
    });
    await page.goto('/horse-sandbox.html');
    await expect(page.locator('#status')).toHaveText('168 tris / horse');
    const forward = page.getByRole('button', { name: 'Move forward' });
    await expect(forward).toBeVisible();
    const position = (await forward.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: position.x + position.width / 2, y: position.y + position.height / 2 }],
    });
    await expect(page.locator('#riding-gaits')).toHaveText('P1 trot');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('#riding-gaits')).toHaveText('P1 stand');

    await page.getByLabel('Two players').check();
    await page.evaluate(() => window.postMessage({ type: 'sandbox-pad-test', throttle: 1 }, '*'));
    await expect(page.locator('#riding-gaits')).toHaveText('P1 stand / P2 gallop');
  } finally {
    await context.close();
  }
});
