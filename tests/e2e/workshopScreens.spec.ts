import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { seedProfiles } from './profiles';
import { installGamepadMock, tapPad } from './gamepadMock';

/** Adventure Workshop: room, station and board screens (keyboard, touch, 2P split). Hooks: window.__ws. */

type Reading = 1 | 2 | 3;

const screens = (page: Page) => page.evaluate(() => (window as any).__ws.screens() as string[]);
const expectScreens = (page: Page, want: string) => expect.poll(async () => (await screens(page)).join(','), { timeout: 15_000 }).toBe(want);
const key = async (page: Page, k: string) => { await page.keyboard.press(k); await page.waitForTimeout(150); };
const expectWorldPlayers = (page: Page, ids: string[]) => expect.poll(() => page.evaluate(() =>
  (window as any).__world?.players?.map((p: { profileId: string }) => p.profileId),
), { timeout: 30_000 }).toEqual(ids);

async function boot(page: Page, url = '/workshop.html'): Promise<void> {
  await seedProfiles(page);
  await page.goto(url);
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title', null, { timeout: 30_000 });
  await page.waitForTimeout(300);
}

/** Joins, starts, and gives each pane a profile and a fresh workshop save. */
async function enter(page: Page, opts: { players: 1 | 2; ws?: 'race' | 'dino'; reading?: Reading; screen?: string; data?: Record<string, unknown>; pads?: boolean; touch?: boolean }): Promise<void> {
  if (opts.touch) {
    const canvas = await page.locator('canvas').first().boundingBox();
    if (!canvas) throw new Error('No workshop canvas');
    await page.touchscreen.tap(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  } else {
    const join = (i: number) => opts.pads ? tapPad(page, i, 0) : key(page, i === 0 ? 'Space' : 'Enter');
    await join(0);
    if (opts.players === 2) await join(1);
    await join(0);
  }
  await expectScreens(page, Array(opts.players).fill('profile').join(','));
  await page.evaluate(({ ws, reading, screen, data }) => {
    const w = (window as any).__ws;
    w.contexts().forEach((ctx: any, i: number) => {
      const id = `p${i + 1}`;
      let save = w.engine.newPlayerSave(reading);
      save = { ...save, workshops: { [ws]: w.engine.progressOf(save, ws) } };
      w.store.setPlayer(id, save);
      ctx.setProfile(id);
      ctx.setWorkshop(ws);
      ctx.go(screen, data);
    });
  }, { ws: opts.ws ?? 'race', reading: opts.reading ?? 2, screen: opts.screen ?? 'room', data: opts.data ?? {} });
  await expectScreens(page, Array(opts.players).fill(opts.screen ?? 'room').join(','));
  await page.waitForTimeout(300);
}

const storedModel = (page: Page, id: string, ws: string) =>
  page.evaluate(({ id, ws }) => JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}')[id]?.workshops?.[ws]?.model as Record<string, string>, { id, ws });

async function buyPart(page: Page, ws: 'race' | 'dino', aspect: string, variant?: string): Promise<string> {
  return page.evaluate(({ ws, aspect, variant }) => {
    const w = (window as any).__ws;
    const c = w.contexts()[0];
    const save = c.save();
    const p = w.engine.progressOf(save, ws);
    const offer = w.engine.shopOffers(ws, p, aspect).find((item: any) => !variant || item.variant === variant);
    if (!offer) throw new Error(`No matching shop offer for ${aspect}`);
    const result = w.engine.purchase(ws, p, aspect, offer.variant);
    if (result.status !== 'bought') throw new Error(`Could not buy ${offer.variant}: ${result.status}`);
    c.commit({ ...save, workshops: { ...save.workshops, [ws]: result.progress } });
    return offer.variant as string;
  }, { ws, aspect, variant });
}

/** Every Phaser Text currently shown in a pane (whitespace-normalised). */
const paneTexts = (page: Page, pane = 0) => page.evaluate((pane) => {
  const out: string[] = [];
  const walk = (o: any) => {
    if (o.type === 'Text' && o.visible !== false) out.push(String(o.text).replace(/\s+/g, ' ').trim());
    o.list?.forEach(walk);
  };
  (window as any).__ws.panes[pane].children.list.forEach(walk);
  return out;
}, pane);

const activeChallenges = (page: Page, id = 'p1', ws = 'race') =>
  page.evaluate(({ id, ws }) => {
    const w = (window as any).__ws;
    const p = w.engine.progressOf(w.store.player(id), ws);
    return (p.active as string[]).map((c) => p.challenges[c]) as { title: string; starterTitle: string; intro: Record<string, string>; stages: { requirements: { text: Record<string, string> }[] }[] }[];
  }, { id, ws });

const roomBuddyX = (page: Page, pane = 0) => page.evaluate((index) =>
  (window as any).__ws.panes[index].children.getByName('workshop-buddy').x as number, pane);

test('room: walk to a station, pick another part, it is saved and the room reopens', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, data: { from: 'wheels' } });
  // New games already own Mud Tires (not equipped).
  const before = await storedModel(page, 'p1', 'race');
  expect(before.wheels).toBe('wheels.road');
  const roomTexts = await paneTexts(page);
  for (const label of ['Wheels', 'Engine', 'Paint', 'Size', 'Springs', 'Test']) expect(roomTexts).toContain(label);

  await key(page, 'Space'); // the focused sign (Wheels): the character walks, then the station opens
  await expectScreens(page, 'station');
  await page.waitForTimeout(900);
  expect(await paneTexts(page)).toContain('Wheels');
  expect(await paneTexts(page)).toContain('Road Tires ✓');
  await key(page, 'KeyD'); // preview the next tires
  await page.waitForTimeout(200);
  expect(await paneTexts(page)).toContain('Mud Tires');
  expect((await storedModel(page, 'p1', 'race')).wheels).toBe('wheels.road'); // previewing changes nothing
  await key(page, 'Space'); // Use it!
  await expectScreens(page, 'room');
  expect((await storedModel(page, 'p1', 'race')).wheels).toBe('wheels.mud');
  // On return it approaches the model from the right, instead of following the still-focused Wheels sign.
  await expect.poll(() => roomBuddyX(page)).toBeLessThan(1440);
  expect(await roomBuddyX(page)).toBeGreaterThan(960);
});

test('station: Back leaves the part as it was and guards the room', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, ws: 'dino' });
  await buyPart(page, 'dino', 'teeth');
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('station', { aspect: 'teeth' }));
  await expectScreens(page, 'station');
  await page.waitForTimeout(700);
  await key(page, 'KeyD');
  await key(page, 'Escape');
  await key(page, 'Escape');
  await expectScreens(page, 'room');
  expect(await paneTexts(page)).not.toContain('Leave the workshop?');
  expect((await storedModel(page, 'p1', 'dino')).teeth).toBe('teeth.flat');
});

test('room: B asks before returning to the workshop picker', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1 });
  await key(page, 'Escape');
  expect(await paneTexts(page)).toContain('Leave the workshop?');
  await key(page, 'Space'); // KB1 confirm: default No
  await expectScreens(page, 'room');
  await key(page, 'Escape');
  await key(page, 'KeyA'); // KB1 left selects Yes
  await key(page, 'Space');
  await expectScreens(page, 'pickWorkshop');
});

test('buddy station: a split-screen player can pick an unlocked buddy for their workshop', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 2, ws: 'dino', data: { from: 'buddies' } });
  await page.evaluate(() => {
    const [p1] = (window as any).__ws.contexts();
    const save = p1.save();
    save.workshops.dino.buddies.unlocked.push('star');
    p1.commit(save);
  });

  await key(page, 'Space');
  await expectScreens(page, 'buddyStation,room');
  expect(await paneTexts(page)).toContain('Twinkle Star');
  await key(page, 'KeyD');
  await key(page, 'Space');
  await expectScreens(page, 'room,room');

  const selections = await page.evaluate(() => {
    const { panes } = (window as any).__ws;
    const saves = JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}');
    return {
      saved: ['p1', 'p2'].map((id) => saves[id].workshops.dino.buddies.selected),
      room: panes.map((pane: any) => pane.children.getByName('workshop-buddy').texture.key),
    };
  });
  expect(selections.saved).toEqual(['star', 'dino']);
  expect(selections.room[0]).toBe('buddy_star');
  expect(selections.room[1]).toMatch(/^buddy_dino_/);
});

test('board: three challenge cards at the player reading level, Test it! opens the run', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, reading: 2, screen: 'board' });
  const ch = await activeChallenges(page);
  expect(ch).toHaveLength(3);
  const learning = await paneTexts(page);
  for (const c of ch) expect(learning).toContain(c.title);
  expect(learning).toContain(ch[0].stages[0].requirements[0].text[2]);
  const first = ch[0].stages[0].requirements[0].text;
  if (first[3] !== first[2]) expect(learning).not.toContain(first[3]);
  expect(learning).toContain('Test it!');
  expect(learning).not.toContain('Wheels: Road Tires'); // no part is highlighted until the vehicle is entered

  // Lowering the reading level changes the wording and keeps the existing board.
  await page.evaluate(() => {
    const w = (window as any).__ws;
    w.store.setPlayer('p1', { ...w.store.player('p1'), reading: 1 });
    w.contexts()[0].go('board');
  });
  const newReaderCards = await activeChallenges(page);
  expect(newReaderCards).toEqual(ch);
  await expect.poll(() => paneTexts(page)).toContain(newReaderCards[0].starterTitle);
  await expect.poll(() => paneTexts(page)).toContain(newReaderCards[0].stages[0].requirements[0].text[1]);
  const starter = await paneTexts(page);
  if (newReaderCards[0].intro[1]) expect(starter).not.toContain(newReaderCards[0].intro[1]);

  // Raising the level keeps all three cards and opens no station (only sets of ten do, 2026-11-29).
  await page.evaluate(() => {
    const w = (window as any).__ws;
    const save = w.store.player('p1');
    w.store.setPlayer('p1', { ...save, reading: 3 });
    w.contexts()[0].go('board');
  });
  const dealt = await activeChallenges(page);
  expect(dealt).toEqual(ch);
  expect(await page.evaluate(() => (window as any).__ws.store.player('p1').workshops.race.unlockedAspects)).toBe(5);
  await expect.poll(() => paneTexts(page)).toContain(dealt[0].stages[0].requirements[0].text[3]);
  const hard = await paneTexts(page);
  const dealtFirst = dealt[0].stages[0].requirements[0].text;
  if (dealtFirst[1] !== dealtFirst[3]) expect(hard).not.toContain(dealtFirst[1]);

  // move to the second card: the detail follows; A on a card starts its test run
  await key(page, 'KeyD');
  await page.waitForTimeout(300);
  expect(await paneTexts(page)).toContain(dealt[1].stages[0].requirements[0].text[3]);
  await key(page, 'Space');
  await expectScreens(page, 'run');
});

test('Starter board: numbered cards and readable directions fit desktop and tablet views', async ({ page }) => {
  const shots = 'test-results/c57-starter-board';
  await mkdir(shots, { recursive: true });
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
    for (const players of [1, 2] as const) {
      await page.setViewportSize(viewport);
      await boot(page);
      await enter(page, { players, reading: 1, screen: 'board' });
      const suffix = `${viewport.width}x${viewport.height}-${players}p`;
      await page.screenshot({ path: `${shots}/starter-board-${suffix}.png` });

      const paneInfo = await page.evaluate(() => {
        const w = (window as any).__ws;
        return w.panes.slice(0, w.contexts().length).map((pane: any) => {
          const all: any[] = [];
          const visit = (o: any) => {
            if (o.type === 'Text' && o.visible !== false) {
              const b = o.getBounds();
              all.push({ text: String(o.text).replace(/\s+/g, ' ').trim(), size: Number.parseFloat(String(o.style?.fontSize)) || 0,
                x: b.x, y: b.y, right: b.right, bottom: b.bottom });
            }
            o.list?.forEach(visit);
          };
          pane.children.list.forEach(visit);
          const check = '\u2713';
          const cards = pane.children.list.filter((o: any) => o.type === 'Container' && o.list?.some((child: any) =>
            child.type === 'Text' && [check, '$', 'X'].includes(String(child.text))));
          return { layout: pane.ctx.layout, size: pane.ctx.size, texts: all,
            cards: cards.map((card: any) => ({ x: card.x,
              label: String(card.list.find((child: any) => child.type === 'Text' && ![check, '$', 'X'].includes(String(child.text)))?.text ?? ''),
              badge: String(card.list.find((child: any) => child.type === 'Text' && [check, '$', 'X'].includes(String(child.text)))?.text ?? '') })) };
        });
      });
      expect(paneInfo).toHaveLength(players);
      for (const pane of paneInfo) {
        expect(pane.layout).toBe(players === 2 ? 'tall' : 'wide');
        const orderedCards = pane.cards.sort((a: any, b: any) => a.x - b.x);
        const starterTitles = (await activeChallenges(page, paneInfo.indexOf(pane) === 0 ? 'p1' : 'p2')).map((c) => c.starterTitle);
        expect(orderedCards.map((card: any) => card.label)).toEqual(starterTitles);
        expect(orderedCards.map((card: any) => card.badge)).toHaveLength(3);
        for (const card of orderedCards) expect(['\u2713', '$', 'X']).toContain(card.badge);
        const paneIndex = paneInfo.indexOf(pane);
        const challenges = await activeChallenges(page, paneIndex === 0 ? 'p1' : 'p2');
        const rendered = pane.texts.map((t: any) => t.text).join(' ');
        const selected = challenges[0];
        if (selected.title !== selected.starterTitle) expect(rendered).not.toContain(selected.title); // Fun Run uses one title
        const intro = selected.intro[1]?.replace(/\s+/g, ' ').trim();
        if (intro) expect(rendered).not.toContain(intro);
        // The selected card shows each Starter story sentence once (the situation; parts are named only after a miss).
        const stories = [...new Set(selected.stages.flatMap((stage) => stage.requirements.map((r) => r.text[1])))];
        const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
        const directions = pane.texts.filter((t: any) => stories.some((line) => flat(t.text) === flat(line)));
        expect(directions.length).toBe(stories.length);
        // Keep the displayed short directions at the project's 40 px logical minimum and inside the pane.
        expect(directions.length).toBeGreaterThan(0);
        for (const text of directions) {
          expect(text.size, `small Starter text: ${text.text}`).toBeGreaterThanOrEqual(40);
          expect(text.x).toBeGreaterThanOrEqual(-1);
          expect(text.right).toBeLessThanOrEqual(pane.size.w + 1);
          expect(text.y).toBeGreaterThanOrEqual(-1);
          expect(text.bottom).toBeLessThanOrEqual(1080 + 1);
        }
      }
      if (viewport.width === 1920 && players === 1) {
        const first = (await activeChallenges(page))[0];
        await key(page, 'Space');
        await expectScreens(page, 'run');
        const runText = await paneTexts(page);
        if (first.title !== first.starterTitle) expect(runText).not.toContain(first.title);
        await page.waitForTimeout(550); // let the run accept the skip input
        await key(page, 'Escape');
        await expectScreens(page, 'results');
        const results = await paneTexts(page);
        expect(results).toContain(first.starterTitle);
        if (first.title !== first.starterTitle) expect(results).not.toContain(first.title);
      }
      await page.evaluate(() => (window as any).__ws.shell?.dispose?.());
      await page.goto('about:blank');
    }
  }
});

for (const [ws, players] of [['race', 1], ['dino', 1], ['race', 2], ['dino', 2]] as const) {
  test(`board ${ws} ${players}P: pressing toward the model never takes focus off the challenge list`, async ({ page }) => {
    await boot(page);
    await enter(page, { players, ws, screen: 'board' });
    const toward = players === 1 ? 'KeyA' : 'KeyW';
    for (let i = 0; i < 3; i++) await key(page, toward);
    // no part label appears, and Space still starts the selected challenge's test
    expect((await paneTexts(page)).some((t) => /^[^:]+: .+/.test(t) && !t.startsWith('Hint'))).toBe(false);
    await key(page, 'Space');
    await expectScreens(page, players === 2 ? 'run,board' : 'run');
  });
}

test('board Help explains the three part badges and Back dismisses it', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, ws: 'dino', screen: 'board' });
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  const button = await page.evaluate(() => {
    const pane = (window as any).__ws.panes[0];
    const help = pane.children.list.find((o: any) => o.list?.some((child: any) => child.text === 'Help'));
    return { x: help.x, y: help.y };
  });
  await page.mouse.click(canvas.x + button.x * canvas.width / 1920, canvas.y + button.y * canvas.height / 1080);
  const legend = '✓ You own all the parts. $ You can buy the parts. Red X Parts you can’t get yet.';
  await expect.poll(() => paneTexts(page)).toContain(legend);
  await key(page, 'Escape');
  await expect.poll(() => paneTexts(page)).not.toContain(legend);
  await expectScreens(page, 'board');
});

test('board: B returns to the room and reopening the board restores card focus', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, screen: 'board' });
  const [, second] = await activeChallenges(page);
  const focusedCard = () => page.evaluate(() => {
    const pane = (window as any).__ws.panes[0];
    return pane.children.list.find((o: any) => o.isFocused)?.list.find((o: any) => o.type === 'Text')?.text as string | undefined;
  });
  await key(page, 'KeyD');
  await expect.poll(focusedCard).toBe(second.title);
  await key(page, 'Escape');
  await expectScreens(page, 'room');
  await key(page, 'Space');
  await expectScreens(page, 'board');
  await expect.poll(focusedCard).toBe(second.title);
});

test('board: Admin Mode shows ten challenges in pages and a New Challenges button', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, screen: 'board' });
  await page.evaluate(() => { (window as any).__ws.shell.setAdminMode(true); });
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('board'));
  await page.waitForTimeout(600);
  const t = await paneTexts(page);
  expect(t).toContain('New Challenges');
  expect(t).toContain('1 / 4');
  const before = await page.evaluate(() => (window as any).__ws.contexts()[0].save().workshops.race.active.join(','));
  expect(before.split(',')).toHaveLength(10);
  // New Challenges: focus it (down from the first card, then right) and confirm
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('board'));
  await page.waitForTimeout(500);
  await key(page, 'KeyS');
  await key(page, 'KeyD');
  await key(page, 'Space');
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => (window as any).__ws.contexts()[0].save().workshops.race.active.join(','));
  expect(after.split(',')).toHaveLength(10);
  expect(after).not.toBe(before);
  await page.evaluate(() => { (window as any).__ws.shell.setAdminMode(false); });
});

test('2P split: both panes show the room, each in its own player colour, and move independently', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 2 });
  for (const pane of [0, 1]) {
    const t = await paneTexts(page, pane);
    for (const label of ['Wheels', 'Engine', 'Test']) expect(t).toContain(label);
  }
  const geo = await page.evaluate(() => (window as any).__ws.contexts().map((c: any) => [c.layout, c.size.w]));
  expect(geo).toEqual([['tall', 960], ['tall', 960]]);
  await page.waitForTimeout(1000); // let the entry flight (WS_BUDDIES.driftMs) settle
  const [p1Home, p2Home] = await Promise.all([roomBuddyX(page, 0), roomBuddyX(page, 1)]);
  await key(page, 'KeyW');
  await expect.poll(async () => Math.abs(await roomBuddyX(page, 0) - p1Home)).toBeGreaterThan(20);
  expect(await roomBuddyX(page, 1)).toBe(p2Home);
  await key(page, 'Escape'); // KB1 only: pane 0 opens the leave confirmation
  await expectScreens(page, 'room,room');
  expect(await paneTexts(page, 0)).toContain('Leave the workshop?');
  await key(page, 'Space'); // KB1 confirm: default No
  await expectScreens(page, 'room,room');
  await key(page, 'Escape');
  await key(page, 'KeyA');
  await key(page, 'Space');
  await expectScreens(page, 'pickWorkshop,room');
});

test('room World globe: Y opens the solo prompt, B cancels, and A goes to the World', async ({ page }) => {
  await installGamepadMock(page, 1);
  await boot(page, '/workshop.html?mobile=0');
  await enter(page, { players: 1, pads: true });
  await tapPad(page, 0, 3);
  expect(await paneTexts(page)).toContain('Go to the World?');
  await tapPad(page, 0, 1);
  await expectScreens(page, 'room');
  expect(await paneTexts(page)).not.toContain('Go to the World?');
  await tapPad(page, 0, 3);
  await tapPad(page, 0, 0);
  await expect(page).toHaveURL(/\/world\.html/);
  await expectWorldPlayers(page, ['p1']);
});

test('room World globe: only the other keyboard can answer, even from the Test board', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 2 });
  await key(page, 'Enter');
  await expectScreens(page, 'room,board');
  const prompt = 'Robin wants to go to the World. OK?';
  await key(page, '1');
  expect(await paneTexts(page, 0)).not.toContain(prompt);
  expect(await paneTexts(page, 1)).toContain(prompt);
  await key(page, 'Space');
  await key(page, 'Escape');
  expect(await paneTexts(page, 1)).toContain(prompt);
  await key(page, 'Backspace');
  expect(await paneTexts(page, 0)).toContain('Not now');
  expect(await paneTexts(page, 1)).not.toContain(prompt);
  await expectScreens(page, 'room,board');
  await key(page, 'Backspace');
  await expectScreens(page, 'room,room');
  await key(page, '0');
  expect(await paneTexts(page, 0)).toContain('Sam wants to go to the World. OK?');
  await key(page, 'Space');
  await expect(page).toHaveURL(/\/world\.html/);
  await expectWorldPlayers(page, ['p1', 'p2']);
});

test('room World globe: either split pane can tap to ask, and only the other pane shows the buttons', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 2, ws: 'dino' });
  const canvas = await page.locator('canvas').first().boundingBox();
  if (!canvas) throw new Error('No workshop canvas');
  const click = (x: number, y: number) => page.mouse.click(canvas.x + x * canvas.width / 1920, canvas.y + y * canvas.height / 1080);
  const globe = await page.evaluate(() => {
    const g = (window as any).__ws.panes[1].children.getByName('world-globe');
    return { x: g.x, y: g.y, w: g.width, h: g.height };
  });
  expect(globe.w).toBeGreaterThanOrEqual(120);
  expect(globe.h).toBeGreaterThanOrEqual(120);
  await click(960 + globe.x + 55, globe.y); // the tappable area extends beyond the art
  const prompt = 'Sam wants to go to the World. OK?';
  await expect.poll(() => paneTexts(page, 0)).toContain(prompt);
  expect(await paneTexts(page, 1)).not.toContain(prompt);
  await click(960 + 280, 650); // the requester's pane cannot tap Yes at the same coordinates
  expect(await paneTexts(page, 0)).toContain(prompt);
  await click(680, 650);
  await expect.poll(() => paneTexts(page, 1)).toContain('Not now');
  await click(960 + globe.x, globe.y);
  await expect.poll(() => paneTexts(page, 0)).toContain(prompt);
  // Let Phaser render the replacement modal before clicking its button.
  await page.evaluate(() => new Promise<void>(resolve => (window as any).__ws.game.events.once('postrender', resolve)));
  await click(280, 650);
  await expect(page).toHaveURL(/\/world\.html/);
  await expectWorldPlayers(page, ['p1', 'p2']);
});

test('mobile: tap a station sign, the character walks there and the station opens; tap Back', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, hasTouch: true });
  const page = await ctx.newPage();
  await boot(page, '/workshop.html?mobile=1');
  await page.mouse.click(800, 450);
  await expectScreens(page, 'profile');
  await page.evaluate(() => {
    const w = (window as any).__ws;
    let save = w.engine.newPlayerSave(2);
    save = { ...save, workshops: { race: w.engine.progressOf(save, 'race') } };
    w.store.setPlayer('p1', save);
    const c = w.contexts()[0];
    c.setProfile('p1'); c.setWorkshop('race'); c.go('room');
  });
  await expectScreens(page, 'room');
  const tap = async (label: string) => {
    // The next screen can be mounted one frame before its hit targets enter Phaser's input list.
    const target = await page.waitForFunction((label) => {
      const w = (window as any).__ws;
      const button = w.panes[0].input._list.find((obj: any) =>
        obj.input?.enabled && obj.visible && obj.list?.some((child: any) => child.text === label));
      if (!button) return null;
      const bounds = w.game.canvas.getBoundingClientRect();
      const size = w.game.scale.gameSize;
      return { x: bounds.left + button.x * bounds.width / size.width, y: bounds.top + button.y * bounds.height / size.height };
    }, label);
    const { x, y } = (await target.jsonValue())!;
    await page.mouse.click(x, y);
  };
  await tap('Wheels');
  await expectScreens(page, 'station');
  await tap('Back');
  await expectScreens(page, 'room');
  await tap('Test');
  await expectScreens(page, 'board');
  await ctx.close();
});

test('room World globe: phone taps open and answer the prompt', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, baseURL });
  try {
    const page = await ctx.newPage();
    await boot(page, '/workshop.html?mobile=1');
    await enter(page, { players: 1, touch: true });
    const canvas = await page.locator('canvas').first().boundingBox();
    if (!canvas) throw new Error('No workshop canvas');
    const tap = (x: number, y: number) => page.touchscreen.tap(canvas.x + x * canvas.width / 1920, canvas.y + y * canvas.height / 1080);
    const globe = await page.evaluate(() => {
      const g = (window as any).__ws.panes[0].children.getByName('world-globe');
      return { x: g.x, y: g.y };
    });
    await tap(globe.x, globe.y);
    await expect.poll(() => paneTexts(page)).toContain('Go to the World?');
    await tap(1160, 650);
    await expect.poll(() => paneTexts(page)).not.toContain('Go to the World?');
    await tap(globe.x, globe.y);
    await expect.poll(() => paneTexts(page)).toContain('Go to the World?');
    await tap(760, 650);
    await expect(page).toHaveURL(/\/world\.html/);
    await expectWorldPlayers(page, ['p1']);
  } finally {
    await ctx.close();
  }
});
