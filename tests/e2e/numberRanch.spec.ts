import { expect, test, type Locator } from '@playwright/test';
import { installGamepadMock, setPad, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';
import { TOWN_LAYOUT } from '../../apps/numberranch/logic/townLayout';

async function closestBadge(labels: Locator): Promise<{ x: number; y: number } | null> {
  return labels.evaluate(element => {
    const canvas = element as HTMLCanvasElement;
    const paint = canvas.getContext('2d');
    if (!paint) return null;
    const { width, height } = canvas;
    const pixels = paint.getImageData(0, 0, width, height).data;
    const background = (x: number, y: number) => {
      const i = (y * width + x) * 4;
      return pixels[i] === 25 && pixels[i + 1] === 39 && pixels[i + 2] === 30 && pixels[i + 3] === 255;
    };
    let point: { x: number; y: number } | null = null;
    let best = Infinity;
    for (let y = 1; y < height - 24; y++) for (let x = 1; x < width - 28; x++) {
      if (!background(x, y) || background(x - 1, y) || background(x, y - 1)) continue;
      if (!background(x + 7, y) || !background(x, y + 14) || background(x, y + 22)) continue;
      const distance = (x + 8 - width / 2) ** 2 + (y + 8 - height / 2) ** 2;
      if (distance >= best) continue;
      best = distance;
      point = { x: x + 8, y: y + 8 };
    }
    return point;
  });
}

test('Number Ranch joins two controllers into one pasture with compact number badges', async ({ page }) => {
  await seedProfiles(page, { names: ['Robin', 'Sam'] });
  await installGamepadMock(page);
  await page.addInitScript(() => {
    localStorage.setItem('hub.numberranch.pasture.v1', JSON.stringify({ seed: 7, herdSize: 25 }));
    localStorage.setItem('hub.numberranch.players.v1', JSON.stringify({ p2: { difficulty: 'hard', op: 'subtract' } }));
  });
  await page.goto('/numberranch.html?mobile=0');
  await page.waitForFunction(() => (window as Window & {
    __numberranch?: { scene: { isActive: (key: string) => boolean } };
  }).__numberranch?.scene.isActive('Title'));

  // Join flow (decision 18): confirm joins, confirm again locks ready, then the slot-0 leader's
  // confirm starts the ride. Operation and difficulty live in Options now, so there are no longer
  // setup rows to navigate past.
  await tapPad(page, 0, 0); // player 0 joins
  await tapPad(page, 1, 0); // player 1 joins
  await tapPad(page, 0, 0); // player 0 ready
  await tapPad(page, 1, 0); // player 1 ready
  await tapPad(page, 0, 0); // leader starts
  await expect(page.locator('.nr-world')).toHaveCount(1);
  await expect(page.locator('.nr-hud')).toHaveCount(2);
  await expect(page.locator('.nr-hud-name')).toHaveText([/Robin/, /Sam/]);
  await expect(page.locator('.nr-hud-line')).toHaveText([/\?\+\?/, /\?−\?/]);
  // Pad players get no gear: Start already opens the menu (decision 20).
  await expect(page.locator('.nr-hud-gear')).toHaveCount(0);
  const stamina = page.getByRole('meter', { name: 'Horse stamina' }).first();
  await tapPad(page, 0, 10);
  await expect(stamina).toHaveAttribute('data-gallop', 'true');
  await tapPad(page, 0, 10);
  await expect(stamina).toHaveAttribute('data-gallop', 'false');
  await expect.poll(async () => !!await closestBadge(page.locator('.nr-labels')), { timeout: 15000 }).toBe(true);
  await setPad(page, 0, { axes: { 0: 0.66, 1: -1 } });
  const corral = page.getByRole('button', { name: 'Open Corral for Robin' });
  await expect(corral).toBeVisible({ timeout: 12_000 });
  await setPad(page, 0, { axes: { 0: 0, 1: 0 } });
  await tapPad(page, 0, 0);
  const town = page.getByRole('region', { name: 'Robin town' });
  await expect(town).toBeVisible();
  await expect(page.getByRole('region', { name: 'Sam game status' })).toBeVisible();
  await tapPad(page, 1, 1);
  await expect(town).toBeVisible();
  await setPad(page, 0, { buttons: { 1: 1 } });
  await expect(town).toBeHidden();
  await setPad(page, 0, { buttons: { 1: 0 } });
  await tapPad(page, 0, 9);
  await expect(page.getByRole('dialog', { name: 'Ride settings' })).toBeVisible();
  await expect(page.getByLabel('Camera angle')).toHaveValue('55');
  await expect(page.getByLabel('Geometry model')).toHaveValue('quaternius');
  await tapPad(page, 0, 12); // Up from the first graphics field to the tab.
  await tapPad(page, 0, 15); // Right to Tweaks.
  await expect(page.getByRole('tab', { name: 'Tweaks' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('slider', { name: 'Zoom at rest' })).toHaveValue('20');
  await expect(page.getByRole('slider', { name: 'Zoom at top speed' })).toHaveValue('24');
  await expect(page.getByRole('slider', { name: 'Pull bar cost' })).toHaveValue('0.3');
  const radius = page.getByRole('slider', { name: 'Terrain streaming radius' });
  const separate = page.getByRole('checkbox', { name: 'Separate screens' });
  await tapPad(page, 0, 13); // Down to the first tweak.
  await expect(separate).toBeFocused();
  await tapPad(page, 0, 0);
  await expect(separate).toBeChecked();
  await expect(page.locator('.nr-split .nr-region-label')).toHaveText([/\S/, /\S/]);
  await tapPad(page, 0, 0);
  await expect(separate).not.toBeChecked();
  await expect(page.locator('.nr-split')).toHaveCount(0);
  await tapPad(page, 0, 13);
  await expect(radius).toBeFocused();
  await tapPad(page, 0, 15);
  await expect(radius).toHaveValue('4');
});

test('phone sidebar ropes a moving horse and keeps the unfinished equation at the corral', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window.speechSynthesis, 'speak', {
        value: (utterance: SpeechSynthesisUtterance) => { document.documentElement.dataset.utterance = utterance.text; },
      });
    });
    await page.goto('/numberranch.html?mobile=1');
    await page.waitForFunction(() => (window as Window & {
      __numberranch?: { scene: { isActive: (key: string) => boolean } };
    }).__numberranch?.scene.isActive('Title'));
    await page.touchscreen.tap(140, 140);
    await page.touchscreen.tap(140, 140);
    const sidebar = page.locator('.nr-sidebar');
    // One minimal line now carries the whole status: `?+?=? <town> 0/5 <coin> 0` (decision 20).
    await expect(sidebar.locator('.nr-hud-line')).toHaveText(/\?\+\?=\?.*0\/5/);
    await page.getByRole('button', { name: 'Graphics' }).tap();
    await page.getByRole('tab', { name: 'Tweaks' }).tap();
    const braking = page.getByRole('slider', { name: 'Horse braking' });
    const endurance = page.getByRole('slider', { name: 'Full stamina gallop time' });
    await braking.fill('2300');
    await endurance.fill('10');
    await page.getByRole('button', { name: 'Reset ride tweaks' }).tap();
    await expect(braking).toHaveValue('1650');
    await expect(endurance).toHaveValue('8');
    const lassoWidth = page.getByRole('slider', { name: 'Lasso width' });
    const normalSpeed = page.getByRole('slider', { name: 'Normal riding speed (%)' });
    const wildSpeed = page.getByRole('slider', { name: 'Wild horse gallop speed (%)' });
    await expect(wildSpeed).toHaveValue('90');
    await expect(wildSpeed).toHaveAttribute('min', '50');
    await expect(wildSpeed).toHaveAttribute('max', '150');
    await wildSpeed.fill('100');
    await expect(normalSpeed).toHaveValue('70');
    await normalSpeed.fill('80');
    await lassoWidth.fill('25');
    await page.getByLabel('Horses at gallop zoom').fill('25');
    await page.getByRole('tab', { name: 'Graphics' }).tap();
    await page.getByLabel('World seed').fill('7');
    await page.getByRole('button', { name: 'Restart ride' }).tap();
    await page.getByRole('button', { name: 'Graphics' }).tap();
    await expect(page.getByLabel('World seed')).toHaveValue('7');
    await page.getByRole('tab', { name: 'Tweaks' }).tap();
    await expect(page.getByLabel('Horses at gallop zoom')).toHaveValue('25');
    await expect(lassoWidth).toHaveValue('25');
    await expect(normalSpeed).toHaveValue('80');
    await expect(wildSpeed).toHaveValue('100');
    await wildSpeed.fill('90');
    await page.getByRole('button', { name: 'Resume' }).tap();

    // Approach a starter horse along the road, within a deliberate casting distance.
    await page.evaluate(() => {
      const world = (window as Window & { __numberRanchWorld?: {
        ranch: { riders: { state: { x: number; y: number } }[]; horses: { number: number }[] };
      } }).__numberRanchWorld!;
      const horse = world.ranch.horses.find(item => item.number === 1);
      if (!horse) throw new Error('Seed 7 should provide a starter horse');
      const { x, y } = world.ranch.riders[0].state;
      Object.assign(horse, { x: x + 210, y, tx: x + 1050, ty: y,
        angle: 0, mode: 'walk', timer: 4, speed: 130, vx: 130, vy: 0 });
    });
    const gallop = sidebar.getByRole('button', { name: 'Gallop' });
    await gallop.tap();
    await expect(gallop).toHaveAttribute('aria-pressed', 'true');
    const labels = page.locator('.nr-labels');
    await expect.poll(async () => !!await closestBadge(labels), { timeout: 15000 }).toBe(true);
    const badge = (await closestBadge(labels))!;
    const position = (await labels.boundingBox())!;
    await page.touchscreen.tap(position.x + badge.x, position.y + badge.y);
    await expect(sidebar.locator('.nr-touch-selected strong')).toHaveText(/^[0-9]+$/);
    const selectedNumber = await sidebar.locator('.nr-touch-selected strong').innerText();
    await expect(sidebar.locator('.nr-touch-selected img')).toBeVisible();
    const lasso = sidebar.getByRole('button', { name: 'Lasso' });
    await expect(lasso).toBeEnabled({ timeout: 12000 });
    await lasso.tap();
    const pull = sidebar.getByRole('button', { name: 'Pull' });
    await expect(pull).toBeVisible();
    const card = page.locator('.nr-catch-preview-open');
    await expect(card.locator('.nr-catch-preview-number')).toHaveText(selectedNumber);
    await expect(card.getByRole('img', { name: 'First catch' })).toBeVisible();
    await expect(card.locator('.nr-catch-preview-name')).toHaveText(/\S+/);
    await expect(card.locator('.nr-catch-preview-type')).toHaveText(/\S+/);
    const name = await card.locator('.nr-catch-preview-name').innerText();
    const type = await card.locator('.nr-catch-preview-type').innerText();
    await expect(page.locator('html')).toHaveAttribute('data-utterance', `${name}, ${type}`);
    // From lasso range the rider can follow the roped horse to finish the catch.
    await expect(sidebar.locator('.nr-hud-line')).toHaveText(/^[0-9]+[+−×]/, { timeout: 25000 });
    await expect(page.getByText(`You caught ${name}`, { exact: true })).toBeVisible();
    await expect(page.getByText('Added to your math', { exact: true })).toBeVisible();
    await page.evaluate(corral => {
      const { ranch, terrain } = (window as Window & { __numberRanchWorld?: {
        ranch: { riders: { state: { x: number; y: number } }[] };
        terrain: { towns: { x: number; y: number }[] };
      } }).__numberRanchWorld!;
      const town = terrain.towns[0];
      Object.assign(ranch.riders[0].state, { x: town.x + corral.x, y: town.y + corral.y + 70 });
    }, TOWN_LAYOUT.corral);
    await page.getByRole('button', { name: 'Open Corral', exact: true }).tap();
    // Only completed equations send horses to the stable.
    await expect(page.locator('.nr-town-panel')).toBeVisible();
    await expect(page.locator('.nr-town-owned-card')).toHaveCount(0);
    await page.locator('.nr-town-close').tap();
    await expect(sidebar.locator('.nr-hud-line')).toHaveText(/^[0-9]+\+\?=\?.*0\/5/);
  } finally {
    await context.close();
  }
});
