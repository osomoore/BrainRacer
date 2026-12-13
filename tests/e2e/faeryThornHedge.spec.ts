import { expect, test } from '@playwright/test';
import { FAERY_CATALOG } from '../../apps/workshop/content/faery/catalog';
import { starterChallenge } from '../../apps/workshop/logic/starters';
import { boardLayout } from '../../apps/workshop/screens/board/layout';
import { installGamepadMock, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

test.use({ hasTouch: true, viewport: { width: 1920, height: 1080 } });

test('controller and touch launch independent Thorn Hedge runs and save their outcomes', async ({ page }) => {
  await seedProfiles(page);
  await installGamepadMock(page, 1);
  await page.goto('/workshop.html');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title');
  await page.evaluate(() => (window as any).__ws.shell.startPanes([{ kind: 'pad', index: 0 }, { kind: 'touch' }]));
  const screens = () => page.evaluate(() => (window as any).__ws.screens());
  await expect.poll(screens).toEqual(['profile', 'profile']);

  const cards = FAERY_CATALOG.starters.slice(0, 2).map((spec) => starterChallenge(FAERY_CATALOG, spec));
  await page.evaluate((cards) => {
    const ws = (window as any).__ws;
    ws.contexts().forEach((ctx: any, i: number) => {
      const id = `p${i + 1}`;
      const save = ws.engine.newPlayerSave(1);
      const progress = ws.engine.newProgress('faery', save.buddySeed, save.reading);
      const card = cards[i];
      if (i === 0) {
        progress.bought.push('wings.dragonfly');
        progress.model.wings = 'wings.dragonfly';
      }
      progress.challenges[card.id] = card;
      progress.active = [card.id];
      ws.store.setPlayer(id, { ...save, workshops: { faery: progress } });
      ctx.setProfile(id);
      ctx.setWorkshop('faery');
      ctx.go('board');
    });
  }, cards);
  await expect.poll(screens).toEqual(['board', 'board']);
  const indices = await page.evaluate((ids) => (window as any).__ws.contexts()
    .map((ctx: any, i: number) => ctx.save().workshops.faery.active.indexOf(ids[i])) as number[], cards.map((c) => c.id));

  const layout = boardLayout('tall', false);
  expect(indices.every((i) => i >= 0 && i < layout.cards.length)).toBe(true);
  for (let i = 0; i < indices[0]; i++) await tapPad(page, 0, 15);
  await tapPad(page, 0, 0);
  const canvas = (await page.locator('canvas').boundingBox())!;
  for (const { x, y } of [layout.cards[indices[1]], layout.testBtn]) {
    await page.touchscreen.tap(canvas.x + (960 + x) * canvas.width / 1920, canvas.y + y * canvas.height / 1080);
  }
  await expect.poll(screens).toEqual(['run', 'run']);

  await page.waitForFunction(() => {
    const panes = (window as any).__ws.panes;
    const find = (objects: any[], name: string): any => {
      for (const object of objects) {
        if (object.name === name) return object;
        const child = object.list && find(object.list, name);
        if (child) return child;
      }
    };
    const flyer = find(panes[0].children.list, 'faery-run-model');
    const walker = find(panes[1].children.list, 'faery-run-model');
    return flyer?.y < -250 && walker?.y === 0
      && flyer.getWorldTransformMatrix().tx > 0 && flyer.getWorldTransformMatrix().tx < 960;
  }, null, { timeout: 15_000 });
  await expect.poll(screens, { timeout: 30_000 }).toEqual(['results', 'results']);
  const saved = await page.evaluate((ids) => {
    const players = JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}');
    const win = players.p1.workshops.faery;
    const fail = players.p2.workshops.faery;
    return { won: !!win.completed[ids[0]], firstWins: win.firstWins, tries: fail.fails[ids[1]], cleared: !!fail.completed[ids[1]] };
  }, cards.map((c) => c.id));
  expect(saved).toEqual({ won: true, firstWins: 1, tries: 1, cleared: false });
});
