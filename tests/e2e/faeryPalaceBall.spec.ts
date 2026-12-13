import { expect, test } from '@playwright/test';
import { FAERY_CATALOG } from '../../apps/workshop/content/faery/catalog';
import { starterChallenge } from '../../apps/workshop/logic/starters';
import { boardLayout } from '../../apps/workshop/screens/board/layout';
import { installGamepadMock, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

test.use({ hasTouch: true, viewport: { width: 1920, height: 1080 } });

test('Palace Ball: the equipped gown gets the spotlight dance while both panes save their result', async ({ page }) => {
  await seedProfiles(page);
  await installGamepadMock(page, 1);
  await page.goto('/workshop.html');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title');
  await page.evaluate(() => (window as any).__ws.shell.startPanes([{ kind: 'pad', index: 0 }, { kind: 'touch' }]));
  const screens = () => page.evaluate(() => (window as any).__ws.screens());
  await expect.poll(screens).toEqual(['profile', 'profile']);

  const id = 'faery-start-gown';
  const spec = FAERY_CATALOG.starters.find((item) => item.id === id)!;
  const card = starterChallenge(FAERY_CATALOG, spec);
  await page.evaluate(({ card }) => {
    const ws = (window as any).__ws;
    ws.contexts().forEach((ctx: any, i: number) => {
      const profile = `p${i + 1}`;
      const save = ws.engine.newPlayerSave(1);
      const progress = ws.engine.newProgress('faery', save.buddySeed, save.reading);
      if (i === 0) {
        progress.bought.push('clothes.ballGown');
        progress.model.clothes = 'clothes.ballGown';
      }
      progress.challenges[card.id] = card;
      progress.active = [card.id];
      ws.store.setPlayer(profile, { ...save, workshops: { faery: progress } });
      ctx.setProfile(profile);
      ctx.setWorkshop('faery');
      ctx.go('board');
    });
  }, { card });
  await expect.poll(screens).toEqual(['board', 'board']);

  // Select the authored starter through the production board controller in the pad pane,
  // and through the board's touch hit targets in the second pane.
  const layout = boardLayout('tall', false);
  const indices = await page.evaluate((challengeId) => (window as any).__ws.contexts().map((ctx: any) =>
    ctx.save().workshops.faery.active.indexOf(challengeId)), id);
  expect(indices.every((i: number) => i >= 0 && i < layout.cards.length)).toBe(true);
  for (let i = 0; i < indices[0]; i++) await tapPad(page, 0, 15);
  await tapPad(page, 0, 0);
  const canvas = (await page.locator('canvas').boundingBox())!;
  for (const { x, y } of [layout.cards[indices[1]], layout.testBtn]) {
    await page.touchscreen.tap(canvas.x + (960 + x) * canvas.width / 1920, canvas.y + y * canvas.height / 1080);
  }
  await expect.poll(screens, { timeout: 15_000 }).toEqual(['run', 'run']);

  const namedStates = (names: string[]) => page.evaluate((names: string[]) => {
    return (window as any).__ws.panes.map((pane: any) => {
      const found: Record<string, boolean | null> = {};
      const visit = (objects: any[]) => objects?.forEach((obj) => {
        if (names.includes(obj.name)) found[obj.name] = !!obj.visible && obj.alpha > 0;
        visit(obj.list);
      });
      visit(pane.children.list);
      return found;
    });
  }, names);

  const stage = () => namedStates(['faery-palace-guests', 'faery-palace-spotlight']);
  await expect.poll(async () => (await stage())[0]).toEqual({ 'faery-palace-guests': true, 'faery-palace-spotlight': false });
  await expect.poll(async () => (await stage())[1]).toEqual({ 'faery-palace-guests': true, 'faery-palace-spotlight': false });
  await expect.poll(async () => (await stage())[0], { timeout: 15_000 })
    .toEqual({ 'faery-palace-guests': true, 'faery-palace-spotlight': true });
  await expect.poll(async () => (await stage())[1], { timeout: 15_000 })
    .toEqual({ 'faery-palace-guests': true, 'faery-palace-spotlight': false });

  await expect.poll(screens, { timeout: 24_000 }).toEqual(['results', 'results']);
  const outcomes = await page.evaluate((challengeId) => {
    const players = JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}');
    return [
      !!players.p1.workshops.faery.completed[challengeId],
      players.p2.workshops.faery.fails[challengeId],
    ];
  }, id);
  expect(outcomes).toEqual([true, 1]);
});
