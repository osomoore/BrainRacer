import { expect, test, type Page } from '@playwright/test';
import { FAERY_CATALOG } from '../../apps/workshop/content/faery/catalog';
import { starterChallenge } from '../../apps/workshop/logic/starters';
import { boardLayout } from '../../apps/workshop/screens/board/layout';
import { installGamepadMock, tapPad } from './gamepadMock';
import { seedProfiles } from './profiles';

test.use({ hasTouch: true, viewport: { width: 1920, height: 1080 } });

async function launchPair(page: Page, part: string, id: string) {
  await seedProfiles(page);
  await installGamepadMock(page, 1);
  await page.goto('/workshop.html');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title');
  await page.evaluate(() => (window as any).__ws.shell.startPanes([{ kind: 'pad', index: 0 }, { kind: 'touch' }]));
  const screens = () => page.evaluate(() => (window as any).__ws.screens());
  await expect.poll(screens).toEqual(['profile', 'profile']);

  const spec = FAERY_CATALOG.starters.find((item) => item.id === id)!;
  const card = starterChallenge(FAERY_CATALOG, spec);
  await page.evaluate(({ card, part }) => {
    const ws = (window as any).__ws;
    ws.contexts().forEach((ctx: any, i: number) => {
      const profile = `p${i + 1}`;
      const save = ws.engine.newPlayerSave(1);
      const progress = ws.engine.newProgress('faery', save.buddySeed, save.reading);
      if (i === 0) {
        progress.bought.push(part);
        progress.model[part.split('.')[0]] = part;
      }
      progress.challenges[card.id] = card;
      progress.active = [card.id];
      ws.store.setPlayer(profile, { ...save, workshops: { faery: progress } });
      ctx.setProfile(profile);
      ctx.setWorkshop('faery');
      ctx.go('board');
    });
  }, { card, part });
  await expect.poll(screens).toEqual(['board', 'board']);

  // Select the production board card and start its real Phaser run in each pane.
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
  return screens;
}

async function namedStates(page: Page, names: string[]) {
  return page.evaluate((names: string[]) => {
    const panes = (window as any).__ws.panes;
    return panes.map((pane: any) => {
      const found: Record<string, boolean | null> = {};
      const visit = (objects: any[]) => objects?.forEach((obj) => {
        if (names.includes(obj.name)) found[obj.name] = !!obj.visible && obj.alpha > 0;
        visit(obj.list);
      });
      visit(pane.children.list);
      return found;
    });
  }, names);
}

async function paneText(page: Page, index: number): Promise<string[]> {
  return page.evaluate((index) => {
    const pane = (window as any).__ws.panes[index];
    const readText = (objects: any[]): string[] => objects.flatMap((obj) => {
      if (!obj.visible) return [];
      if (typeof obj.text === 'string') return [obj.text.replace(/\s+/g, ' ').trim()];
      return obj.list ? readText(obj.list) : [];
    });
    return readText(pane.children.list);
  }, index);
}

for (const { title, part, id, obstacle, retryClue } of [
  { title: 'Frozen Door', part: 'element.fire', id: 'faery-start-fire', obstacle: 'faery-frozen-ice', retryClue: 'Look for heat. Try more magic for thick ice.' },
  { title: "Mouse's Little Door", part: 'wand.shrink', id: 'faery-start-shrink', obstacle: 'faery-mouse-door', retryClue: 'Try a spell. If it is still stuck, try more magic.' },
]) {
  test(`${title}: the spell clears the obstacle for the equipped build and both panes save their result`, async ({ page }) => {
    const screens = await launchPair(page, part, id);
    const states = () => namedStates(page, [obstacle, 'faery-doorway']);
    await expect.poll(async () => (await states())[1]).toEqual({ [obstacle]: true, 'faery-doorway': false });
    await expect.poll(async () => (await states())[0], { timeout: 15_000 })
      .toEqual({ [obstacle]: false, 'faery-doorway': true });
    await expect.poll(screens, { timeout: 24_000 }).toEqual(['results', 'results']);
    const partName = FAERY_CATALOG.variants.find(({ id }) => id === part)!.name;
    const texts = await paneText(page, 1);
    expect(texts).toContain(retryClue);
    expect(texts.join(' ')).not.toContain(partName);
    const outcomes = await page.evaluate((challengeId) => {
      const players = JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}');
      return [
        !!players.p1.workshops.faery.completed[challengeId],
        players.p2.workshops.faery.fails[challengeId],
        // A win must also retire the card from the active board, not just mark it completed.
        players.p1.workshops.faery.active.includes(challengeId),
      ];
    }, id);
    expect(outcomes).toEqual([true, 1, false]);
  });
}
