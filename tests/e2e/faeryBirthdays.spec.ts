import { expect, test, type Page } from '@playwright/test';
import { seedProfiles } from './profiles';

async function openFaeryPane(page: Page, prepare: 'admin' | 'blocked' | 'fail' | 'restore' | 'starter' | 'tower') {
  await page.goto('/workshop.html?mobile=1');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title');
  await tapLabel(page, 'Tap to play', 'title');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['profile']);
  await page.evaluate((mode) => {
    const { contexts, engine, store, shell } = (window as any).__ws;
    const [ctx] = contexts();
    if (mode !== 'restore') {
      const save = engine.newPlayerSave(mode === 'starter' ? 1 : 2);
      const progress = engine.progressOf(save, 'faery');
      const model = mode === 'starter' ? progress.model : { ...progress.model, wand: mode === 'admin' ? 'wand.enlarge' : 'wand.sparkle',
        wings: 'wings.dragonfly', clothes: mode === 'tower' ? 'clothes.barkArmor' : 'clothes.ballGown',
        lantern: 'lantern.starlight', shoes: 'shoes.ruby' };
      const now = new Date();
      const dayKey = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
      const story = mode === 'admin' || mode === 'blocked' ? 'snow-queen' : mode === 'tower' ? 'rapunzel' : 'cinderella';
      save.workshops.faery = { ...progress, model,
        bought: ['wand.enlarge', 'wings.dragonfly', mode === 'starter' ? 'clothes.ballGown' : model.clothes, 'lantern.starlight', 'shoes.ruby'],
        birthday: { dayKey, ordinaryWinsToday: 3, assignedStoryId: story,
          announcementPendingStoryId: mode === 'admin' || mode === 'tower' ? null : story,
          completedStoryIds: mode === 'admin' ? ['jack'] : [], lastCompletedDayKey: null },
      };
      store.setPlayer('p1', save);
    }
    ctx.setProfile('p1');
    ctx.setWorkshop('faery');
    if (mode === 'admin') shell.setAdminMode(true);
    ctx.go('room');
  }, prepare);
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['room']);
}

const text = (page: Page, fragment: string) => page.evaluate((target) => {
  const scene = (window as any).__ws.contexts()[0].scene;
  return scene.children.list.some((o: any) => o.visible && typeof o.text === 'string' && o.text.includes(target));
}, fragment);

async function tap(page: Page, target: string, byName: boolean, sceneKey = 'pane0') {
  const point = await page.waitForFunction(({ target, byName, sceneKey }) => {
    const game = (window as any).__ws?.game;
    if (!game?.scene.isActive(sceneKey)) return;
    const scene = game.scene.getScene(sceneKey);
    const matches = (o: any): boolean => o.text === target || o.list?.some(matches);
    const o = scene.input._list.find((item: any) => item.input?.enabled && item.visible &&
      (byName ? item.name === target : matches(item)));
    if (!o || o.isEnabled === false) return;
    const bounds = game.canvas.getBoundingClientRect();
    return { x: bounds.left + o.x * bounds.width / game.scale.gameSize.width,
      y: bounds.top + o.y * bounds.height / game.scale.gameSize.height };
  }, { target, byName, sceneKey });
  const position = await point.jsonValue() as { x: number; y: number };
  await page.touchscreen.tap(position.x, position.y);
}

const tapNamed = (page: Page, name: string) => tap(page, name, true);
const tapLabel = (page: Page, label: string, sceneKey?: string) => tap(page, label, false, sceneKey);

async function finishStage(page: Page, label = 'Continue') {
  await page.waitForTimeout(1450);
  await tapLabel(page, label);
}

async function pressPad(page: Page, button: number) {
  await page.evaluate((index) => (window as any).birthdayPad = index, button);
  await page.waitForTimeout(190);
  await page.evaluate(() => (window as any).birthdayPad = -1);
  await page.waitForTimeout(160);
}

test.use({ hasTouch: true, viewport: { width: 1280, height: 720 } });

test.beforeEach(async ({ page }) => {
  await seedProfiles(page);
  await page.addInitScript(() => {
    const padState = window as unknown as { birthdayPad: number };
    padState.birthdayPad = -1;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{
      id: 'Test Standard Gamepad', mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: padState.birthdayPad === i })),
    }] });
  });
});

test('New Reader can open birthday help, act on a retry clue, and wear the reward', async ({ page }) => {
  await openFaeryPane(page, 'starter');
  await expect.poll(() => text(page, 'A birthday story!')).toBe(true);
  await page.waitForTimeout(400);
  await tapLabel(page, 'See story');
  await expect.poll(() => text(page, 'Help Cinderella get to the dance.')).toBe(true);
  await expect.poll(() => text(page, 'Grow the pumpkin')).toBe(true);
  await page.waitForTimeout(400);
  await pressPad(page, 12); // Move up from Start Story to Help me pick.
  await pressPad(page, 0);
  await expect.poll(() => text(page, 'Pick Enlarge at Wand.')).toBe(true);
  expect(await text(page, 'Pick Dragonfly Wings at Wings.')).toBe(true);
  expect(await text(page, 'Pick Ball Gown at Clothes.')).toBe(true);
  await pressPad(page, 1);
  await expect.poll(() => text(page, 'Dress for the dance')).toBe(true);
  await tapNamed(page, 'birthday-start-story');
  await expect.poll(() => text(page, 'The pumpkin is still small.')).toBe(true);
  expect(await text(page, 'Pick Enlarge at Wand.')).toBe(true);
  await tapLabel(page, 'Back to room');

  await page.evaluate(() => {
    const [ctx] = (window as any).__ws.contexts();
    const save = ctx.save();
    Object.assign(save.workshops.faery.model, { wand: 'wand.enlarge', wings: 'wings.dragonfly', clothes: 'clothes.ballGown' });
    ctx.commit(save);
  });
  await tapNamed(page, 'birthday-test');
  await tapNamed(page, 'birthday-start-story');
  for (const success of ['The pumpkin is a gold cart.', 'Cinderella gets to the palace in time.', 'The door is open for the dance.']) {
    await expect.poll(() => text(page, success), { timeout: 12_000 }).toBe(true);
    await pressPad(page, 0);
  }
  await expect.poll(() => text(page, 'Home: Royal Palace at Midnight')).toBe(true);
  expect(await text(page, 'New look: Midnight Ball Gown')).toBe(true);
  expect(await text(page, 'Open Home to see your new room.')).toBe(true);
  await tapLabel(page, 'See new look');
  await tapLabel(page, 'Wear it');
  await expect.poll(() => page.evaluate(() =>
    (window as any).__ws.contexts()[0].save().workshops.faery.faeryBirthdayLooks['clothes.ballGown']))
    .toBe('cinderella');
});

test('Faery birthday retries, unlocks both cosmetics, and remembers the selected rewards', async ({ page }) => {
  await openFaeryPane(page, 'fail');
  await expect.poll(() => text(page, 'Happy Birthday!')).toBe(true);
  await page.waitForTimeout(400);
  await tapLabel(page, 'Hooray!');
  await expect.poll(() => text(page, 'Happy Birthday!')).toBe(false);
  await tapNamed(page, 'birthday-test');
  await expect.poll(() => text(page, 'A Pumpkin Coach')).toBe(true);
  await expect.poll(() => text(page, 'Race to the Palace')).toBe(true);
  await expect.poll(() => text(page, 'Join the Ball')).toBe(true);
  expect(await text(page, 'Enlarge wand')).toBe(false);
  await tapNamed(page, 'birthday-start-story');
  // A failed first stage ends the attempt while leaving the same story available.
  await expect.poll(() => text(page, 'Use the Enlarge wand')).toBe(true);
  expect(await text(page, 'A Pumpkin Coach')).toBe(true);
  expect(await text(page, 'Almost there!')).toBe(false);
  expect(await text(page, 'Ball Gown or fancy wings')).toBe(false);
  await expect.poll(() => page.evaluate(() => {
    const { scene } = (window as any).__ws.contexts()[0];
    return scene.children.getByName('birthday-stage-background')?.list[0]?.texture?.key ?? '';
  })).toMatch(/cinderella-road-set\.webp$/);
  expect(await page.evaluate(() => {
    const { scene, size } = (window as any).__ws.contexts()[0];
    return scene.children.getByName('birthday-narration').getBounds().top / size.h;
  })).toBeGreaterThan(0.73);
  await finishStage(page, 'Back to room');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['room']);

  await page.evaluate(() => {
    const [ctx] = (window as any).__ws.contexts();
    const save = ctx.save();
    save.workshops.faery.model.wand = 'wand.enlarge';
    ctx.commit(save);
  });
  await tapNamed(page, 'birthday-test');
  await tapNamed(page, 'birthday-start-story');
  await winCinderella(page);
  expect(await text(page, 'Once you own')).toBe(false);
  await finishStage(page, 'Celebrate!');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['birthdayRewards']);
  await expect.poll(() => text(page, 'Midnight Ball Gown')).toBe(true);
  await tapNamed(page, 'birthday-use-reward');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['station']);
  await tapLabel(page, 'Back');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['room']);
  await tapNamed(page, 'birthday-backgrounds');
  await tapNamed(page, 'birthday-next-reward');
  await expect.poll(() => text(page, 'Royal Palace at Midnight')).toBe(true);
  await tapNamed(page, 'birthday-use-reward');

  await openFaeryPane(page, 'restore');
  await expect.poll(() => page.evaluate(() => {
    const [ctx] = (window as any).__ws.contexts();
    const painting = ctx.scene.children.getByName('faery-birthday-room-painting');
    return painting?.list[0]?.texture?.key ?? '';
  })).toMatch(/cinderella-scene-[1-4]\.webp$/);
  const restored = await page.evaluate(() => {
    const [ctx] = (window as any).__ws.contexts();
    const progress = ctx.save().workshops.faery;
    return {
      completed: progress.birthday.completedStoryIds,
      assignment: progress.birthday.assignedStoryId,
      backdrop: progress.faeryBirthdayBackground,
      appearance: progress.faeryBirthdayLooks['clothes.ballGown'],
      parent: progress.model.clothes,
      oldSideButton: !!ctx.scene.children.getByName('faery-view-toggle'),
    };
  });
  expect(restored).toEqual({ completed: ['cinderella'], assignment: null, backdrop: 'cinderella',
    appearance: 'cinderella', parent: 'clothes.ballGown', oldSideButton: false });
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('station', { aspect: 'clothes' }));
  await expect.poll(() => page.evaluate(() => {
    const { scene } = (window as any).__ws.contexts()[0];
    return scene.children.getByName('faery-birthday-room-painting')?.list[0]?.texture?.key ?? '';
  })).toMatch(/cinderella-scene-[1-4]\.webp$/);
});

async function winCinderella(page: Page) {
  for (let i = 1; i <= 3; i++) {
    await expect.poll(() => page.evaluate(() => {
      const { scene } = (window as any).__ws.contexts()[0];
      return scene.children.list.filter((o: any) => o.visible && typeof o.text === 'string').map((o: any) => o.text);
    }), { timeout: 12_000 }).toContain('GOAL ' + i + ' OF 3  ·  COMPLETE!');
    if (i === 3) {
      await expect.poll(() => page.evaluate(() => {
        const { scene } = (window as any).__ws.contexts()[0];
        return scene.children.getByName('birthday-stage-background')?.list[0]?.texture?.key ?? '';
      })).toMatch(/cinderella-scene-[1-4]\.webp$/);
    }
    await pressPad(page, 0);
  }
  await expect.poll(() => text(page, 'You unlocked Royal Palace at Midnight and Midnight Ball Gown!')).toBe(true);
}

test('A failed Rapunzel climb stays below the window and reveals the next clue', async ({ page }) => {
  await openFaeryPane(page, 'tower');
  await tapNamed(page, 'birthday-test');
  expect(await text(page, 'Climbing Boots')).toBe(false);
  await tapNamed(page, 'birthday-start-story');
  await expect.poll(() => text(page, 'GOAL 1 OF 3  ·  COMPLETE!')).toBe(true);
  await page.evaluate(() => {
    const { scene } = (window as any).__ws.contexts()[0];
    const sample = { closest: Infinity };
    (window as any).birthdayClimb = sample;
    scene.events.on('postupdate', () => {
      const faery = scene.children.getByName('faery-run-model');
      const rapunzel = scene.children.getByName('birthday-cast-lead');
      if (faery && rapunzel?.visible) sample.closest = Math.min(sample.closest, faery.y - rapunzel.y);
    });
  });
  await pressPad(page, 0);
  await expect.poll(() => text(page, 'Climbing Boots')).toBe(true);
  expect(await page.evaluate(() => (window as any).birthdayClimb.closest)).toBeGreaterThan(100);
  expect(await text(page, 'The High Window')).toBe(true);
  expect(await text(page, 'bright lantern')).toBe(false);
});

test('Rapunzel names the required base item when the appearance cannot be previewed', async ({ page }) => {
  await openFaeryPane(page, 'tower');
  await page.evaluate(() => {
    const { contexts, engine } = (window as any).__ws;
    const [ctx] = contexts();
    const save = ctx.save();
    const progress = save.workshops.faery;
    const gear = { wand: 'wand.disenchant', shoes: 'shoes.climbing', lantern: 'lantern.moonBeam' };
    Object.assign(progress.model, gear);
    progress.bought.push(...Object.values(gear));
    progress.unlockedAspects = engine.catalog('faery').aspects.length;
    ctx.commit(save);
  });
  await tapNamed(page, 'birthday-test');
  await tapNamed(page, 'birthday-start-story');
  for (let i = 1; i <= 3; i++) {
    await expect.poll(() => text(page, `GOAL ${i} OF 3  ·  COMPLETE!`), { timeout: 12_000 }).toBe(true);
    await pressPad(page, 0);
  }
  await expect.poll(() => text(page, 'You earned Rosevine Tower and Rosevine Wings!')).toBe(true);
  expect(await text(page, 'Once you own Butterfly Wings, choose Appearance at the Wings station.')).toBe(true);
  await tapLabel(page, 'Celebrate!');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['room']);
  await expect.poll(() => page.evaluate(() =>
    (window as any).__ws.contexts()[0].save().workshops.faery.birthday.completedStoryIds)).toContain('rapunzel');
});

test('An announced birthday shows how to prepare when no owned outfit can clear it', async ({ page }) => {
  await openFaeryPane(page, 'blocked');
  await expect.poll(() => text(page, 'The Snow Queen')).toBe(true);
  await page.waitForTimeout(400);
  await tapLabel(page, 'Hooray!');
  await tapNamed(page, 'birthday-test');
  await expect.poll(() => text(page, 'Look for new gear.')).toBe(true);
  await expect.poll(() => text(page, 'Remember Home')).toBe(true);
  await tapNamed(page, 'birthday-change-gear');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.contexts()[0].save().workshops.faery.birthday.assignedStoryId))
    .toBe('snow-queen');
});

test('Faery birthday Admin Mode offers the next story immediately and keeps the real save', async ({ page }) => {
  await openFaeryPane(page, 'admin');
  const persistedBirthday = () => page.evaluate(() => (window as any).__ws.store.player('p1').workshops.faery.birthday);
  const sandboxBirthday = () => page.evaluate(() => (window as any).__ws.contexts()[0].save().workshops.faery.birthday);
  const original = await persistedBirthday();
  expect(original.assignedStoryId).toBe('snow-queen');
  await expect.poll(() => text(page, 'Happy Birthday!')).toBe(true);
  expect(await sandboxBirthday()).toMatchObject({ assignedStoryId: 'cinderella', ordinaryWinsToday: 0, completedStoryIds: [] });
  await page.waitForTimeout(400);
  await tapLabel(page, 'Hooray!');
  await tapNamed(page, 'birthday-test');
  await expect.poll(() => text(page, 'Cinderella: A Night at the Palace')).toBe(true);
  await tapNamed(page, 'birthday-start-story');
  await winCinderella(page);
  expect(await sandboxBirthday()).toMatchObject({ assignedStoryId: 'rapunzel', completedStoryIds: ['cinderella'] });
  await finishStage(page, 'Celebrate!');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['birthdayRewards']);
  await tapLabel(page, 'Back');
  await expect.poll(() => page.evaluate(() => (window as any).__ws.screens())).toEqual(['station']);
  await tapLabel(page, 'Back');
  await expect.poll(() => text(page, 'Next Birthday Test')).toBe(true);
  await page.waitForTimeout(400);
  await tapLabel(page, 'OK');
  await tapNamed(page, 'birthday-test');
  await expect.poll(() => text(page, 'Rapunzel: The Tower in the Woods')).toBe(true);

  await page.evaluate(() => {
    const { contexts, shell } = (window as any).__ws;
    shell.setAdminMode(false);
    contexts()[0].go('room');
  });
  await expect.poll(sandboxBirthday).toEqual(original);
  expect(await persistedBirthday()).toEqual(original);
});
