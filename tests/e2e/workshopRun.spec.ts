import { expect, test, type Page } from '@playwright/test';
import { CATALOGS } from '../../apps/workshop/content';
import { solveAffordable } from '../../apps/workshop/logic/affordability';
import { available } from '../../apps/workshop/logic/available';
import { solve } from '../../apps/workshop/logic/solver';
import { successReasons } from '../../apps/workshop/logic/successReasons';
import { cleverWinMessage, resolveSpec } from '../../apps/workshop/logic/text';
import type { Challenge, RunResult } from '../../apps/workshop/core/types';
import { flatChecks } from '../../apps/workshop/logic/util';
import { seedProfiles } from './profiles';

/**
 * Adventure Workshop: run + results screens (fail / win / payout / hint / reading level / Admin Mode / 2P / Dino / multi-stage).
 * Hooks: window.__ws. Set WS_SHOTS=<dir> to also save screenshots of the results screens.
 */

type Reading = 1 | 2 | 3;
type Ws = 'race' | 'dino';

const screens = (page: Page) => page.evaluate(() => (window as any).__ws.screens() as string[]);
const expectScreens = (page: Page, want: string, timeout = 15_000) =>
  expect.poll(async () => (await screens(page)).join(','), { timeout }).toBe(want);
const key = async (page: Page, k: string) => { await page.keyboard.press(k); await page.waitForTimeout(150); };

async function boot(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await seedProfiles(page);
  await page.goto('/workshop.html');
  await page.waitForFunction(() => (window as any).__ws?.state().scene === 'title', null, { timeout: 30_000 });
  await page.waitForTimeout(300);
}

/** Joins (1P or 2P), then gives each pane profile p1 / p2 with a fresh save, and opens `screen`. */
async function enter(page: Page, opts: { players: 1 | 2; ws?: Ws; reading?: Reading; screen?: string }): Promise<void> {
  await key(page, 'Space');
  if (opts.players === 2) await key(page, 'Enter');
  await key(page, 'Space');
  await expectScreens(page, Array(opts.players).fill('profile').join(','));
  await page.evaluate(({ ws, reading, screen }) => {
    const w = (window as any).__ws;
    w.contexts().forEach((ctx: any, i: number) => {
      const id = `p${i + 1}`;
      let save = w.engine.newPlayerSave(reading);
      save = { ...save, workshops: { [ws]: w.engine.progressOf(save, ws) } };
      w.store.setPlayer(id, save);
      ctx.setProfile(id);
      ctx.setWorkshop(ws);
      ctx.go(screen);
    });
  }, { ws: opts.ws ?? 'race', reading: opts.reading ?? 2, screen: opts.screen ?? 'board' });
  await expectScreens(page, Array(opts.players).fill(opts.screen ?? 'board').join(','));
  await page.waitForTimeout(300);
}

interface TextInfo { text: string; color: string; size: number }

/** Phaser Text objects shown in a pane (inside Buttons too). */
const paneTexts = (page: Page, pane = 0): Promise<string[]> => paneTextInfo(page, pane).then((t) => t.map((x) => x.text));
const paneTextInfo = (page: Page, pane = 0) => page.evaluate((pane) => {
  const out: TextInfo[] = [];
  const walk = (o: any) => {
    if (o.type === 'Text' && o.visible !== false) {
      out.push({ text: String(o.text).replace(/\s+/g, ' ').trim(), color: String(o.style.color), size: parseInt(String(o.style.fontSize), 10) });
    }
    o.list?.forEach(walk);
  };
  (window as any).__ws.panes[pane].children.list.forEach(walk);
  return out;
}, pane) as Promise<TextInfo[]>;

const saved = (page: Page, id = 'p1', ws: Ws = 'race') => page.evaluate(({ id, ws }) =>
  JSON.parse(localStorage.getItem('workshop.players.v1') ?? '{}')[id]?.workshops?.[ws] as any, { id, ws });
const rawPlayers = (page: Page) => page.evaluate(() => localStorage.getItem('workshop.players.v1') ?? '');

const activeIds = (page: Page, pane = 0, ws: Ws = 'race') => page.evaluate(({ pane, ws }) => {
  const w = (window as any).__ws;
  return w.engine.progressOf(w.contexts()[pane].save(), ws).active as string[];
}, { pane, ws });

/** Id of an offered challenge the current build fails (or passes). */
const pickChallenge = (page: Page, pane: number, ws: Ws, wantPass: boolean) => page.evaluate(({ pane, ws, wantPass }) => {
  const w = (window as any).__ws;
  const p = w.engine.progressOf(w.contexts()[pane].save(), ws);
  return p.active.find((id: string) => w.engine.evaluate(ws, p.model, p.challenges[id]).passed === wantPass) as string | undefined;
}, { pane, ws, wantPass });

/** Buys the supporting parts and sets the pane's build to an affordable solution. */
async function useSolution(page: Page, pane: number, ws: Ws, challengeId: string): Promise<void> {
  const d = await page.evaluate(({ pane, ws, challengeId }) => {
    const w = (window as any).__ws;
    const p = w.engine.progressOf(w.contexts()[pane].save(), ws);
    const ch = p.challenges[challengeId];
    return {
      challenge: ch,
      progress: p,
    };
  }, { pane, ws, challengeId });
  const sol = solveAffordable(CATALOGS[ws], flatChecks(d.challenge), d.progress);
  expect(sol, 'the challenge has an affordable solution').not.toBeNull();
  const owned = available(CATALOGS[ws], d.progress);
  const purchases = Object.entries(sol!.build).filter(([, variant]) => !owned.has(variant));
  await page.evaluate(({ pane, ws, build, purchases }) => {
    const c = (window as any).__ws.contexts()[pane];
    const save = c.save();
    const w = (window as any).__ws;
    let p = w.engine.progressOf(save, ws);
    for (const [aspect, variant] of purchases) {
      const out = w.engine.purchase(ws, p, aspect, variant);
      if (out.status !== 'bought') throw new Error(`Could not buy ${variant}: ${out.status}`);
      p = out.progress;
    }
    c.commit({ ...save, workshops: { ...save.workshops, [ws]: { ...p, model: build } } });
  }, { pane, ws, build: sol!.build, purchases });
}

const goRun = (page: Page, pane: number, challengeId: string) =>
  page.evaluate(({ pane, challengeId }) => (window as any).__ws.contexts()[pane].go('run', { challengeId }), { pane, challengeId });

const visibleRunBuddies = (page: Page, pane: number) => page.evaluate((index) => {
  const scene = (window as any).__ws.panes[index];
  const keys: string[] = [];
  const visit = (obj: any) => {
    if (obj.name === 'run-buddy' && obj.visible) keys.push(obj.texture.key);
    obj.list?.forEach(visit);
  };
  scene.children.list.forEach(visit);
  return keys;
}, pane);

/** Opens the run, waits past the input guard, skips with B. */
async function skipToResults(page: Page, back = 'Escape', pane = 0): Promise<void> {
  const want = (await screens(page)).map((s, i) => (i === pane ? 'results' : s)).join(',');
  await page.waitForTimeout(550);
  await key(page, back);
  await expectScreens(page, want);
  await page.waitForTimeout(550); // results ignore input for a moment
}

const shot = async (page: Page, name: string) => {
  const dir = process.env.WS_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
};

/** Layout checks for a results screen: nothing overlaps, text >= 40 px, tap targets >= 120 px, buttons never cover text. */
async function expectCleanLayout(page: Page, pane: number): Promise<void> {
  const r = await page.evaluate((pane) => {
    const scene = (window as any).__ws.panes[pane];
    const texts: { text: string; b: { x: number; y: number; w: number; h: number }; size: number }[] = [];
    const buttons: { x: number; y: number; w: number; h: number }[] = [];
    const walk = (o: any, inBtn: boolean) => {
      const isBtn = typeof o.w === 'number' && typeof o.h === 'number' && o.type === 'Container' && o.visible !== false;
      if (isBtn && o.alpha > 0) buttons.push({ x: o.x - o.w / 2, y: o.y - o.h / 2, w: o.w, h: o.h });
      if (o.type === 'Text' && o.visible !== false && !inBtn && !o.parentContainer) {
        const b = o.getBounds();
        texts.push({ text: String(o.text).slice(0, 30), b: { x: b.x, y: b.y, w: b.width, h: b.height }, size: parseInt(String(o.style.fontSize), 10) });
      }
      o.list?.forEach((c: any) => walk(c, inBtn || isBtn));
    };
    scene.children.list.forEach((o: any) => walk(o, false));
    return { texts, buttons, w: scene.ctx.size.w };
  }, pane);
  const hit = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, tol = 6) =>
    a.x + tol < b.x + b.w && b.x + tol < a.x + a.w && a.y + tol < b.y + b.h && b.y + tol < a.y + a.h;
  expect(r.buttons.length).toBeGreaterThanOrEqual(2);
  for (const b of r.buttons) { expect(b.h).toBeGreaterThanOrEqual(120); expect(b.w).toBeGreaterThanOrEqual(120); }
  for (const t of r.texts) {
    expect(t.size, t.text).toBeGreaterThanOrEqual(40);
    expect(t.b.x, t.text).toBeGreaterThanOrEqual(-4);
    expect(t.b.x + t.b.w, t.text).toBeLessThanOrEqual(r.w + 4);
    for (const b of r.buttons) expect(hit(t.b, b), `${t.text} overlaps a button`).toBe(false);
  }
  for (let i = 0; i < r.buttons.length; i++) for (let j = i + 1; j < r.buttons.length; j++) expect(hit(r.buttons[i], r.buttons[j], 2)).toBe(false);
  for (let i = 0; i < r.texts.length; i++) for (let j = i + 1; j < r.texts.length; j++) {
    expect(hit(r.texts[i].b, r.texts[j].b, 14), `${r.texts[i].text} / ${r.texts[j].text}`).toBe(false);
  }
}

test('fail: red cross, fail counted, Run again re-runs, the hint appears after three fails', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, reading: 2 });
  const id = (await pickChallenge(page, 0, 'race', false))!;
  expect(id).toBeTruthy();
  const reqText = await page.evaluate((id) => {
    const w = (window as any).__ws;
    return w.engine.progressOf(w.contexts()[0].save(), 'race').challenges[id].stages[0].requirements[0].text[2] as string;
  }, id);

  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  await skipToResults(page);
  let info = await paneTextInfo(page);
  expect(info.map((t) => t.text)).toContain('Not yet!');
  expect(info.map((t) => t.text)).toContain('Pick a Test');
  expect(info.map((t) => t.text)).not.toContain('New Tests');
  expect(info.map((t) => t.text)).toContain(reqText);
  const cross = info.find((t) => t.text === '✗');
  expect(cross, 'a red cross').toBeTruthy();
  expect(cross!.color).toBe('#e8232a');
  expect((await saved(page)).fails[id]).toBe(1);
  // C38: a failure line names a part (and is remembered for the card); it replaces the old "Hint:" line.
  const notes = (await saved(page)).failHints?.[id] ?? [];
  expect(notes.length).toBeGreaterThan(0);
  expect(info.some((t) => t.text.startsWith('Hint:'))).toBe(false);
  await expectCleanLayout(page, 0);
  await shot(page, 'results-fail');

  for (const n of [2, 3]) {
    await key(page, 'KeyA'); await key(page, 'KeyA'); // Workshop -> Pick a Test -> Run again
    await key(page, 'Space');
    await expectScreens(page, 'run');
    await skipToResults(page);
    expect((await saved(page)).fails[id]).toBe(n);
    info = await paneTextInfo(page);
    expect(info.some((t) => t.text.startsWith('Hint:')), `no aspect hint after ${n} fails`).toBe(false);
    expect((await saved(page)).failHints?.[id]?.length, `failure hint after ${n} fails`).toBeGreaterThan(0);
  }
  await expectCleanLayout(page, 0);
  await shot(page, 'results-fail-hint');
  // the Workshop button (focused after a fail) goes back to the room
  await key(page, 'Space');
  await expectScreens(page, 'room');
});

test('run input: a press right after opening is ignored, A fast-forwards with a >> icon, B skips exactly once', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1 });
  const id = (await pickChallenge(page, 0, 'race', false))!;
  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  const speed = () => page.evaluate(() => (window as any).__ws.panes[0].tweens.timeScale as number);
  const iconShown = () => page.evaluate(() => (window as any).__ws.panes[0].children.list.some((o: any) => o.type === 'Image' && o.texture?.key === 'ws:ff-icon' && o.visible));
  await page.keyboard.press('Space'); // inside the input guard
  await page.waitForTimeout(100);
  expect(await speed()).toBe(1);
  expect(await iconShown()).toBe(false);
  await page.waitForTimeout(500);
  await key(page, 'Space');
  expect(await speed()).toBe(4);
  expect(await iconShown()).toBe(true);
  await key(page, 'Space');
  expect(await speed()).toBe(1);
  await key(page, 'Space');
  // B twice in a row: one fail only
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expectScreens(page, 'results');
  expect(await speed()).toBe(1); // the run restored the speed when it was torn down
  expect((await saved(page)).fails[id]).toBe(1);
});

test('run: leaving mid-run (pane exit) cleans up and records nothing', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1 });
  const id = (await pickChallenge(page, 0, 'race', false))!;
  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  await page.waitForTimeout(500);
  await page.keyboard.press('Space'); // fast-forward on, then abandon the run from outside
  await page.waitForTimeout(150);
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('room'));
  await expectScreens(page, 'room');
  await page.waitForTimeout(1500);
  expect(await screens(page)).toEqual(['room']);
  expect((await saved(page)).fails[id] ?? 0).toBe(0);
  expect(await page.evaluate(() => (window as any).__ws.panes[0].tweens.timeScale)).toBe(1);
  // leaving the pane (exit to the title) mid-run is fine too
  await page.evaluate((id) => (window as any).__ws.contexts()[0].go('run', { challengeId: id }), id);
  await expectScreens(page, 'run');
  await page.evaluate(() => (window as any).__ws.contexts()[0].exit());
  await page.waitForTimeout(800);
  expect((await saved(page)).fails[id] ?? 0).toBe(0);
});

test('win: green check, currency saved, board refills, replay does not pay again', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, reading: 2 });
  const id = (await pickChallenge(page, 0, 'race', false))!;
  await useSolution(page, 0, 'race', id);
  const before = await saved(page);
  expect(typeof before.wallet).toBe('number');

  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  // let it play to the end naturally, fast-forwarded
  await page.waitForTimeout(550);
  await key(page, 'Space');
  await expectScreens(page, 'results', 60_000);
  await page.waitForTimeout(600);
  const info = await paneTextInfo(page);
  const texts = info.map((t) => t.text);
  expect(texts).toContain('It worked!');
  expect(texts).toContain('New Tests');
  expect(info.find((t) => t.text === '✓')?.color).toBe('#2fb84f');
  expect(texts).not.toContain('✗');
  const after = await saved(page);
  expect(after.completed[id].payout).toBeGreaterThan(0);
  expect(after.wallet).toBe(before.wallet + after.completed[id].payout);
  const { challenge, result } = await page.evaluate((id) => {
    const w = (window as any).__ws;
    const p = w.engine.progressOf(w.contexts()[0].save(), 'race');
    const challenge = p.challenges[id];
    return { challenge, result: w.engine.evaluate('race', p.completed[id].build, challenge) };
  }, id) as { challenge: Challenge; result: RunResult };
  const reasons = successReasons(CATALOGS.race, challenge, result, 2);
  expect(reasons.length).toBe(result.requirements.filter((r) => r.passed).length);
  expect(texts).toEqual(expect.arrayContaining(reasons));
  await expectCleanLayout(page, 0);
  await shot(page, 'results-first-win');

  // Test button: the board has three cards and the solved one was replaced
  await key(page, 'Space'); // focused: Test after a win
  await expectScreens(page, 'board');
  const active = await activeIds(page);
  expect(active).toHaveLength(3);
  expect(active).not.toContain(id);

  // Replaying a completed challenge cannot pay again; the run screen guards it from selection.
  const replay = await page.evaluate(({ id, after }) => {
    const w = (window as any).__ws;
    return w.engine.recordWin('race', after, id, after.completed[id].build, 9999);
  }, { id, after });
  expect(replay.payout).toBe(0);
  expect(replay.progress.wallet).toBe(after.wallet);
  expect(replay.progress.completed[id]).toEqual(after.completed[id]);
});

test('results text follows the reading level', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, reading: 1 });
  for (const level of [1, 2, 3] as Reading[]) {
    const { id, req } = await page.evaluate((level) => {
      const w = (window as any).__ws;
      const save = { ...w.store.player('p1'), reading: level };
      const progress = w.engine.progressOf(save, 'race');
      const refreshed = { ...save, workshops: { ...save.workshops, race: progress } };
      w.store.setPlayer('p1', refreshed);
      const id = progress.active.find((challengeId: string) =>
        !w.engine.evaluate('race', progress.model, progress.challenges[challengeId]).passed);
      if (!id) throw new Error(`No failing race challenge at ${level}`);
      return {
        id,
        req: progress.challenges[id].stages[0].requirements[0].text as Record<Reading, string>,
      };
    }, level);
    await goRun(page, 0, id);
    await expectScreens(page, 'run');
    await skipToResults(page);
    const t = await paneTexts(page);
    expect(t).toContain(req[level]);
    for (const other of ([1, 2, 3] as Reading[]).filter((l) => l !== level)) expect(t).not.toContain(req[other]);
    await expectCleanLayout(page, 0);
    await page.evaluate(() => (window as any).__ws.contexts()[0].go('board'));
    await expectScreens(page, 'board');
  }
});

test('a clever tenth win earns one star, opens Gears, and deals the featured Test', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, reading: 3 });
  const challenge = resolveSpec(CATALOGS.race, {
    stages: [{ scenario: 'jump', facets: [{ facet: 'jump.speed', level: 2 }] }],
  }, { id: 'race-clever', seed: 42, tier: 2, source: 'generated' });
  await page.evaluate((challenge) => {
    const ctx = (window as any).__ws.contexts()[0];
    const save = ctx.save();
    const p = save.workshops.race;
    ctx.commit({ ...save, workshops: { ...save.workshops, race: {
      ...p, active: [challenge.id], challenges: { ...p.challenges, [challenge.id]: challenge },
      model: { ...p.model, wheels: 'wheels.racing', engine: 'engine.turbo' },
      firstWins: 9, bought: ['wheels.racing', 'engine.turbo'], buddies: { ...p.buddies, progress: 9 },
    } } });
  }, challenge);
  await goRun(page, 0, challenge.id);
  await expectScreens(page, 'run');
  await skipToResults(page);
  const texts = await paneTexts(page);
  const result = await page.evaluate((id) => {
    const w = (window as any).__ws;
    const p = w.engine.progressOf(w.contexts()[0].save(), 'race');
    return w.engine.evaluate('race', p.completed[id].build, p.challenges[id]);
  }, challenge.id) as RunResult;
  const reasons = successReasons(CATALOGS.race, challenge, result, 3);
  expect(reasons.length).toBe(result.requirements.filter((r) => r.passed).length);
  expect(texts).toEqual(expect.arrayContaining(reasons));
  expect(texts).toContain(cleverWinMessage(CATALOGS.race, 3, challenge.seed));
  const progress = await saved(page);
  expect(progress.firstWins).toBe(10);
  expect(progress.buddies.unlocked).toHaveLength(2);
  expect(progress.buddies.progress).toBe(0);
  expect(progress.unlockedAspects).toBe(7);
  // Station welcome: one free Gears part and a dealt card that needs it (the build alone cannot win it).
  const welcome = await page.evaluate(() => {
    const w = (window as any).__ws;
    const p = w.engine.progressOf(w.contexts()[0].save(), 'race');
    const free = p.freeParts?.gears;
    const needsFree = p.active.filter((id: string) => !w.engine.evaluate('race', p.model, p.challenges[id]).passed
      && w.engine.evaluate('race', { ...p.model, gears: free }, p.challenges[id]).passed);
    return { free, needsFree: needsFree.length };
  });
  expect(welcome.free).toBeTruthy();
  expect(welcome.needsFree).toBeGreaterThan(0);
  await expectCleanLayout(page, 0);
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('room'));
  await expectScreens(page, 'room');
  expect(await paneTexts(page)).toContain('Gears');
  expect(await paneTexts(page)).not.toContain('Bumpers');
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('station', { aspect: 'gears' }));
  await expectScreens(page, 'station');
  await key(page, 'KeyD');
  expect(await paneTexts(page)).toContain('Buy for 8');
});

test('Admin Mode: a failed or passed run never touches the real save', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1 });
  await page.evaluate(() => (window as any).__ws.shell.setAdminMode(true));
  const real = await rawPlayers(page);
  await page.evaluate(() => (window as any).__ws.contexts()[0].go('board'));
  await page.waitForTimeout(400);
  const failId = (await page.evaluate(() => {
    const w = (window as any).__ws;
    const p = w.contexts()[0].save().workshops.race;
    return p.active.find((id: string) => !w.engine.evaluate('race', p.model, p.challenges[id]).passed) as string;
  }))!;
  for (let i = 0; i < 3; i++) {
    await goRun(page, 0, failId);
    await expectScreens(page, 'run');
    await skipToResults(page);
    expect((await paneTexts(page))).toContain('Not yet!');
    expect((await paneTexts(page)).some((t) => t.startsWith('Hint:'))).toBe(false); // nothing is counted in the sandbox
  }
  expect(await rawPlayers(page)).toBe(real);

  // a winning build in the sandbox
  const d = await page.evaluate((id) => {
    const w = (window as any).__ws;
    const p = w.contexts()[0].save().workshops.race;
    return { challenge: p.challenges[id], avail: [...w.engine.available('race', p)] as string[] };
  }, failId);
  const sol = solve(CATALOGS.race, flatChecks(d.challenge), new Set(d.avail), { stopAtFirst: true })!;
  await page.evaluate((build) => {
    const c = (window as any).__ws.contexts()[0];
    const s = c.save();
    c.commit({ ...s, workshops: { ...s.workshops, race: { ...s.workshops.race, model: build } } });
  }, sol.build);
  await goRun(page, 0, failId);
  await expectScreens(page, 'run');
  await skipToResults(page);
  const t = await paneTexts(page);
  expect(t).toContain('It worked!');
  expect(t.some((x) => x.startsWith('New part'))).toBe(false);
  expect(await rawPlayers(page)).toBe(real);
  await page.evaluate(() => (window as any).__ws.shell.setAdminMode(false));
});

test('2P: both panes run at once and each results screen belongs to its own player', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 2 });
  const failId = (await pickChallenge(page, 0, 'race', false))!;
  const winId = (await pickChallenge(page, 1, 'race', false))!;
  await useSolution(page, 1, 'race', winId);
  await page.evaluate(() => {
    const ctx = (window as any).__ws.contexts()[1];
    const save = ctx.save();
    save.workshops.race.buddies = { unlocked: ['dino', 'star'], selected: 'star', progress: 0 };
    ctx.commit(save);
  });
  await goRun(page, 0, failId);
  await goRun(page, 1, winId);
  await expectScreens(page, 'run,run');
  await page.waitForTimeout(550);
  await expect.poll(() => visibleRunBuddies(page, 0)).toEqual([expect.stringMatching(/^buddy_dino_/)]);
  await expect.poll(() => visibleRunBuddies(page, 1)).toEqual(['buddy_star']);
  await key(page, 'Escape'); // KB1 = pane 0 only
  await expectScreens(page, 'results,run');
  expect(await visibleRunBuddies(page, 0)).toEqual([]);
  expect(await visibleRunBuddies(page, 1)).toEqual(['buddy_star']);
  await key(page, 'Backspace'); // KB2 = pane 1
  await expectScreens(page, 'results,results');
  await page.waitForTimeout(600);
  const t0 = await paneTexts(page, 0);
  const t1 = await paneTexts(page, 1);
  expect(t0).toContain('Not yet!');
  expect(t0).toContain('✗');
  expect(t0).not.toContain('✓');
  expect(t1).toContain('It worked!');
  expect(t1).toContain('✓');
  expect(t1.some((x) => x.startsWith('New part'))).toBe(false);
  expect((await saved(page, 'p1')).fails[failId]).toBe(1);
  expect((await saved(page, 'p1')).completed[failId]).toBeUndefined();
  expect((await saved(page, 'p2')).completed[winId].payout).toBeGreaterThan(0);
  expect((await saved(page, 'p2')).fails[winId] ?? 0).toBe(0);
  await expectCleanLayout(page, 0);
  await expectCleanLayout(page, 1);
  await shot(page, 'results-2p');
});

test('Dino Lab: a run plays through (fast-forward) and reaches the results', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, ws: 'dino' });
  const id = (await pickChallenge(page, 0, 'dino', false))!;
  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  await page.waitForTimeout(550);
  await expect.poll(() => visibleRunBuddies(page, 0)).toEqual([expect.stringMatching(/^buddy_dino_/)]);
  await key(page, 'Space');
  await expectScreens(page, 'results', 60_000);
  await page.waitForTimeout(600);
  expect(await paneTexts(page)).toContain('Not yet!');
  await expectCleanLayout(page, 0);
  expect((await saved(page, 'p1', 'dino')).fails[id]).toBe(1);
});

/** Puts the biggest generated challenge of an Admin Mode sandbox in the pane and returns its id. */
async function bigChallenge(page: Page, ws: Ws, minStages: number): Promise<string> {
  return page.evaluate(({ ws, minStages }) => {
    const w = (window as any).__ws;
    const c = w.contexts()[0];
    let best: { id: string; reqs: number; progress: any } | undefined;
    for (let seed = 1; seed <= 60; seed++) {
      const p = w.engine.adminSandbox(ws, w.engine.progressOf(c.save(), ws), seed, 10);
      for (const id of p.active) {
        const ch = p.challenges[id];
        const reqs = ch.stages.reduce((n: number, s: any) => n + s.requirements.length, 0);
        if (ch.stages.length >= minStages && (!best || reqs > best.reqs)) best = { id, reqs, progress: p };
      }
    }
    if (!best) throw new Error('no multi-stage challenge found');
    w.shell.sandboxes.set('p1', ws, best.progress);
    return best.id;
  }, { ws, minStages });
}

for (const [layout, players] of [['wide', 1], ['tall', 2]] as const) {
  test(`multi-stage challenge at Confident Reader plays to results and fits the ${layout} pane`, async ({ page }) => {
    await boot(page);
    await enter(page, { players, reading: 3 });
    await page.evaluate(() => (window as any).__ws.shell.setAdminMode(true));
    const id = await bigChallenge(page, 'race', 3);
    await goRun(page, 0, id);
    await expectScreens(page, players === 2 ? 'run,board' : 'run');
    await page.waitForTimeout(550);
    await key(page, 'Space'); // fast-forward through all the stages
    await expectScreens(page, players === 2 ? 'results,board' : 'results', 90_000);
    await page.waitForTimeout(600);
    const info = await paneTextInfo(page);
    const marks = info.filter((t) => t.text === '✓' || t.text === '✗');
    const stageBadges = info.filter((t) => /^[1-3]$/.test(t.text));
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(stageBadges.length).toBeGreaterThanOrEqual(1);
    await expectCleanLayout(page, 0);
    await shot(page, `results-multistage-${layout}`);
    // page through when the list is long
    const pages = info.find((t) => /^\d \/ \d$/.test(t.text));
    if (layout === 'tall') expect(pages, 'a long Hard checklist is paged in the tall pane').toBeTruthy();
    if (pages) {
      const n = Number(pages.text.split(' / ')[1]);
      for (let p = 2; p <= n; p++) {
        await key(page, 'KeyD'); // right at the right-most button flips the page
        await page.waitForTimeout(200);
        expect(await screens(page)).toContain('results');
        expect(await paneTexts(page)).toContain(`${p} / ${n}`);
        await expectCleanLayout(page, 0);
        await shot(page, `results-multistage-${layout}-p${p}`);
      }
    }
    await page.evaluate(() => (window as any).__ws.shell.setAdminMode(false));
  });
}

test('Dino Lab: aborting runs early leaves no orphaned tweens behind', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, ws: 'dino' });
  const id = (await pickChallenge(page, 0, 'dino', false))!;
  const tweenCount = () => page.evaluate(() => (window as any).__ws.panes[0].tweens.getTweens().length as number);
  const abort = async (): Promise<void> => {
    await goRun(page, 0, id);
    await expectScreens(page, 'run');
    await page.waitForTimeout(1500); // let the scenario start its loops (clouds, sun, gait...)
    await skipToResults(page);
    await page.evaluate(() => (window as any).__ws.contexts()[0].go('board'));
    await expectScreens(page, 'board');
    await page.waitForTimeout(300);
  };
  await abort(); // warm-up: lazily created screens may add a few persistent tweens
  const base = await tweenCount();
  for (let i = 0; i < 5; i++) await abort();
  expect(await tweenCount()).toBeLessThanOrEqual(base);
});

for (const ws of ['race', 'dino'] as const) for (const players of [1, 2] as const) for (const via of ['Pick a Test', 'Back'] as const) {
  test(`${ws} ${players}P: after a failed test, ${via} returns to the same selected challenge`, async ({ page }) => {
    await boot(page);
    await enter(page, { players, ws, reading: 2 });
    // the last failing challenge on the page, so the default selection (the first card) is not accidentally right
    const pick = await page.evaluate((ws) => {
      const w = (window as any).__ws;
      const p = w.engine.progressOf(w.contexts()[0].save(), ws);
      const idx = p.active.map((id: string, i: number) => (w.engine.evaluate(ws, p.model, p.challenges[id]).passed ? -1 : i)).filter((i: number) => i >= 0).pop() as number;
      return { idx, id: p.active[idx] as string, text: p.challenges[p.active[idx]].stages[0].requirements[0].text[2] as string };
    }, ws);
    expect(pick.idx).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < pick.idx; i++) await key(page, 'KeyD');
    await page.waitForTimeout(300);
    expect(await paneTexts(page)).toContain(pick.text);
    await key(page, 'Space'); // A on the card starts its test
    await expectScreens(page, players === 2 ? 'run,board' : 'run');
    await skipToResults(page);
    expect((await saved(page, 'p1', ws)).fails[pick.id]).toBe(1);
    if (via === 'Pick a Test') { await key(page, 'KeyA'); await key(page, 'Space'); } else await key(page, 'Escape');
    await expectScreens(page, players === 2 ? 'board,board' : 'board');
    await page.waitForTimeout(400);
    const texts = await paneTexts(page);
    expect(texts, 'the failed challenge is still selected').toContain(pick.text);
    expect(texts).toContain('Test it!');
    await shot(page, `board-return-${ws}-${players}p`);
  });
}

test('buddy: a clearly visible buddy stands in the room and runs along in a run', async ({ page }) => {
  await boot(page);
  await enter(page, { players: 1, screen: 'room' });
  const room = await page.evaluate(() => {
    const b = (window as any).__ws.panes[0].children.getByName('workshop-buddy');
    return b && { visible: b.visible, alpha: b.alpha, w: b.displayWidth, h: b.displayHeight, x: b.x, y: b.y };
  });
  expect(room, 'room buddy exists').toBeTruthy();
  expect(room.visible && room.alpha > 0.9).toBe(true);
  expect(Math.max(room.w, room.h)).toBeGreaterThanOrEqual(100);
  expect(room.x).toBeGreaterThan(0);
  expect(room.x).toBeLessThan(1920);
  const id = (await pickChallenge(page, 0, 'race', false))!;
  await goRun(page, 0, id);
  await expectScreens(page, 'run');
  await page.waitForTimeout(900);
  expect(await visibleRunBuddies(page, 0)).toHaveLength(1);
  const run = await page.evaluate(() => {
    const out: any[] = [];
    const visit = (o: any) => { if (o.name === 'run-buddy') out.push({ w: o.displayWidth, h: o.displayHeight, x: o.x, y: o.y }); o.list?.forEach(visit); };
    (window as any).__ws.panes[0].children.list.forEach(visit);
    return out[0];
  });
  expect(Math.max(run.w, run.h)).toBeGreaterThanOrEqual(100);
  expect(run.x).toBeGreaterThan(0);
  expect(run.x).toBeLessThan(1920);
  expect(run.y).toBeGreaterThan(0);
  expect(run.y).toBeLessThan(1080);
});
