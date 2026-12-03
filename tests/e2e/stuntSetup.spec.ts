import { expect, test, type Page } from '@playwright/test';
import { installGamepadMock, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

async function boot(page: Page, mobile = false): Promise<void> {
  await page.goto(`/stunt.html?mobile=${Number(mobile)}`);
  await page.waitForFunction(() => (window as any).__stunt?.scene.isActive('Title'));
  await expect.poll(() => lobbyText(page)).toContain('MATH STUNT RACER');
}

function lobbyText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const read = (objects: any[]): string[] => objects.filter(object => object.visible).flatMap(object =>
      object.type === 'Container' ? read(object.list) : object.type === 'Text' ? [object.text as string] : []);
    return read((window as any).__stunt.scene.getScene('Title').children.list);
  });
}

function racePlayers(page: Page) {
  return page.evaluate(() => {
    const game = (window as any).__stunt;
    return game.scene.isActive('Stunt') ? game.scene.getScene('Stunt').players : null;
  });
}

test('Stunt lobby lets two devices choose or create profiles side by side', async ({ page }) => {
  await installGamepadMock(page, 1);
  await seedProfiles(page, { names: ['Robin'] });
  await boot(page);
  await tapPad(page, 0, 0); // Pad claims Player 1.
  await expect.poll(() => lobbyText(page)).toContain('Controller 1');
  await page.keyboard.press('Enter'); // Keyboard claims Player 2.
  await expect.poll(async () => (await lobbyText(page)).filter(text => text === 'WHO IS PLAYING?')).toHaveLength(2);

  await tapPad(page, 0, 15); // New
  await tapPad(page, 0, 0);
  await expect.poll(() => lobbyText(page)).toContain("WHAT'S YOUR NAME?");
  await page.keyboard.press('Enter'); // Player 2 can choose while Player 1 is entering a name.
  await expect.poll(() => lobbyText(page)).toContain('READY!');
  expect(await lobbyText(page)).toContain("WHAT'S YOUR NAME?");
  expect(await lobbyText(page)).not.toContain('Press A to play');

  await tapPad(page, 0, 0); // A
  await tapPad(page, 0, 12); // Wrap to the bottom row.
  await tapPad(page, 0, 15);
  await tapPad(page, 0, 15);
  await tapPad(page, 0, 0); // Done
  await expect.poll(() => lobbyText(page)).toContain('Press A to play');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hub.profiles')!))).toEqual([
    expect.objectContaining({ name: 'Robin' }), expect.objectContaining({ name: 'A' }),
  ]);

  await page.keyboard.press('Enter'); // Only Player 1 can start.
  expect(await lobbyText(page)).toContain('Press A to play');
  await tapPad(page, 0, 0);
  await expect.poll(() => racePlayers(page)).toEqual([
    { profile: expect.objectContaining({ name: 'A' }), device: { kind: 'pad', index: 0 } },
    { profile: expect.objectContaining({ name: 'Robin' }), device: { kind: 'kb', layout: 2 } },
  ]);
});

test('Stunt lobby supports creating and selecting a profile on touch', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await boot(page, true);
    const tap = async (x: number, y: number) => {
      const canvas = await page.locator('canvas').boundingBox();
      if (!canvas) throw new Error('Stunt canvas missing');
      await page.touchscreen.tap(canvas.x + x * canvas.width / 1920, canvas.y + y * canvas.height / 1080);
    };
    await tap(960, 531);
    await expect.poll(() => lobbyText(page)).toContain('+ New');
    await tap(960, 502);
    await expect.poll(() => lobbyText(page)).toContain("WHAT'S YOUR NAME?");
    await tap(722, 539); // A
    await tap(1119, 856); // Done
    await expect.poll(() => lobbyText(page)).toContain('READY!');
    await tap(960, 1013);
    await expect.poll(() => racePlayers(page)).toEqual([
      { profile: expect.objectContaining({ name: 'A' }), device: { kind: 'touch' } },
    ]);
  } finally {
    await context.close();
  }
});
