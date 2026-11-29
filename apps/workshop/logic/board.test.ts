import { expect, it } from 'vitest';
import { WS_BUDDIES } from '../config';
import { CATALOGS } from '../content';
import { READING_LEVELS, type ReadingLevel, type WorkshopCatalog, type WorkshopProgress } from '../core/types';
import { affordability, boardCategory } from './affordability';
import { aspectOrder, partsVisible, visibleAspectIds } from './aspects';
import { newProgress, purchase, recordWin, refreshBoard, setPart } from './board';
import { index } from './catalogIndex';
import { evaluate } from './evaluate';
import { challengeKey } from './generator';
import { makePracticeChallenge } from './practice';
import { shopOffers } from './shop';
import { solve } from './solver';
import { currencyStarters } from './starters';
import { partTag } from './stats';
import { flatChecks } from './util';

function assertBoard(cat: WorkshopCatalog, p: WorkshopProgress, phase: string) {
  const budget = affordability(cat, p);
  const context = `${cat.id} win ${p.firstWins} ${phase}, wallet ${p.wallet}`;
  expect(new Set(p.active).size, context).toBe(3);
  const cards = p.active.map((id) => {
    const card = p.challenges[id];
    const checks = flatChecks(card);
    const solution = budget.cheapest(checks);
    expect(solution, `${context}, ${id}`).not.toBeNull();
    const visible = new Set(visibleAspectIds(cat, p));
    for (const { id: aspect, starters: [free] } of cat.aspects) {
      if (!visible.has(aspect)) {
        expect(solution!.build[aspect]).toBe(free);
        expect(p.model[aspect]).toBe(free);
      }
    }
    for (const stage of card.stages) for (const requirement of stage.requirements) {
      expect(visible.has(requirement.hint.aspect), `${context}, ${requirement.facet} hint`).toBe(true);
      if (requirement.namedFixes?.length) {
        expect(requirement.namedFixes.some(parts => partsVisible(cat, p, parts)), `${context}, ${requirement.facet} fix`).toBe(true);
      }
    }
    return { id, category: boardCategory(solution!.cost, p.wallet), ready: solve(cat, checks, budget.owned, { ref: p.model }) };
  });
  const ready = cards.filter((card) => card.ready);
  expect(ready.length, context).toBeGreaterThanOrEqual(1);
  expect(ready.map(({ id }) => id), context).toEqual(cards.filter((c) => c.category === 'ready').map(({ id }) => id));

  return ready[0];
}

function categories(cat: WorkshopCatalog, p: WorkshopProgress) {
  const budget = affordability(cat, p);
  return p.active.map((id) => boardCategory(budget.cheapest(flatChecks(p.challenges[id]))?.cost ?? Infinity, p.wallet));
}

function shopper(cat: WorkshopCatalog, level: ReadingLevel, seed: number, wins: number) {
  let p = refreshBoard(cat, { ...newProgress(cat, seed, level), genSeq: seed });
  let next = assertBoard(cat, p, `${level} seed ${seed} initial`);
  expect(categories(cat, p)).toEqual(['ready', 'affordable', 'future']);
  for (let i = 1; i <= wins; i++) {
    const won = next.id;
    const build = next.ready!.build;
    for (const [aspect, variant] of Object.entries(build)) {
      if (p.model[aspect] === variant) continue;
      const equipped = setPart(cat, p, aspect, variant);
      expect(equipped.active).toEqual(p.active);
      p = equipped;
      assertBoard(cat, p, `${level} seed ${seed} after equip`);
    }
    const previousCount = p.unlockedAspects;
    const outcome = recordWin(cat, p, won, build, i);
    expect(outcome.firstWin, `${level} seed ${seed} win ${i}`).toBe(true);
    expect(p.active.filter((id) => !outcome.progress.active.includes(id)), `${level} seed ${seed} win ${i} removed cards`).toEqual([next.id]);
    expect(outcome.newChallenges).toHaveLength(1);
    p = outcome.progress;
    const unlocked = i % WS_BUDDIES.winsPerUnlock === 0 && previousCount < cat.aspects.length;
    expect(p.unlockedAspects).toBe(previousCount + Number(unlocked));
    if (unlocked) {
      const aspect = aspectOrder(cat)[previousCount];
      const featured = p.challenges[outcome.newChallenges[0]];
      const budget = affordability(cat, p);
      const checks = flatChecks(featured);
      expect(budget.solve(checks)).not.toBeNull();
      expect(index(cat).byAspect.get(aspect)?.some(part =>
        !budget.cheapest([...checks, { kind: 'noTag', tag: partTag(part.id) }]))).toBe(true);
      expect(p.pendingAspects).toEqual([]);
      expect([...budget.owned].filter(id => index(cat).variantById.get(id)?.aspect === aspect))
        .toEqual([cat.aspects.find(a => a.id === aspect)!.starters[0]]);
    }
    next = assertBoard(cat, p, `${level} seed ${seed} after win`);
    const cheapest = cat.aspects.flatMap(({ id: aspect }) => shopOffers(cat, p, aspect).map((offer) => ({ ...offer, aspect })))
      .filter(({ affordable }) => affordable).sort((a, b) => a.price - b.price)[0];
    if (!cheapest) continue;
    const bought = purchase(cat, p, cheapest.aspect, cheapest.variant);
    expect(bought.status).toBe('bought');
    // Purchases can change the mix, but keep every card and every owned solution.
    expect(new Set(bought.progress.active)).toEqual(new Set(p.active));
    expect(evaluate(cat, next.ready!.build, bought.progress.challenges[next.id]).passed).toBe(true);
    p = bought.progress;
    next = assertBoard(cat, p, `${level} seed ${seed} after purchase`);
  }
}

it('keeps a READY card through win 9 and the next purchase in the Dino hard seed-1 shopper run', () => {
  shopper(CATALOGS.dino, 3, 1, 9);
});

it.each([false, true])('features the new Dino Tail as soon as there is a vacancy (another READY card: %s)', anotherReady => {
  const cat = CATALOGS.dino;
  const p = { ...newProgress(cat, 1, 2), firstWins: 9, wallet: 24 };
  const make = (id: string, variant: string) => makePracticeChallenge(cat, id, 1, 0, [index(cat).variantById.get(variant)!]);
  const won = make('won', p.model.color);
  const other = make('other', anotherReady ? p.model.teeth : 'teeth.mega');
  const future = make('future', 'size.huge');
  p.active = [won.id, other.id, future.id];
  p.challenges = Object.fromEntries([won, other, future].map(card => [card.id, card]));
  const result = recordWin(cat, p, won.id, p.model, 10);
  const next = result.progress;
  expect(next.active).toEqual(expect.arrayContaining([other.id, future.id]));
  expect(result.newChallenges).toHaveLength(1);
  const featured = next.challenges[result.newChallenges[0]];
  const budget = affordability(cat, next);
  const checks = flatChecks(featured);
  expect(featured.stages[0].requirements[0].hint.aspect).toBe('tail');
  const free = p.model.tail;
  if (anotherReady) {
    expect(featured.id).toBe('dino-start-river');
    expect(budget.solve(checks)?.cost).toBeGreaterThan(0);
  } else {
    expect(flatChecks(featured)).toEqual([{ kind: 'tag', tag: partTag(free) }]);
    expect(budget.solve(checks)?.cost).toBe(0);
  }
});

it('defers a featured starter until there is a vacancy in its category', () => {
  const cat = CATALOGS.dino;
  const p = newProgress(cat, 1, 3);
  const byId = (id: string) => cat.variants.find((part) => part.id === id)!;
  const starters = currencyStarters(cat);
  const nextStarter = starters.findIndex(({ challenge }) => challenge.id === 'dino-start-river');
  const make = (id: string, part: string) => makePracticeChallenge(cat, id, 1, 0, [byId(part)]);
  const ready = make('ready', p.model.color);
  const affordable = make('affordable', 'tail.long');
  const future = make('future', 'color.blue');
  const state = {
    ...p, firstWins: 8, wallet: 2, nextStarter,
    active: [ready.id, affordable.id, future.id],
    challenges: { [ready.id]: ready, [affordable.id]: affordable, [future.id]: future },
  };
  const won = recordWin(cat, state, ready.id, state.model, 9);
  expect(won.firstWin).toBe(true);
  expect(won.progress.active).toEqual(expect.arrayContaining([affordable.id, future.id]));
  expect(won.progress.active).not.toContain('dino-start-river');
  expect(won.progress.nextStarter).toBe(nextStarter);
  assertBoard(cat, won.progress, 'featured starter deferred');

  const needsFuture = refreshBoard(cat, { ...state, wallet: 4, active: [ready.id, affordable.id] });
  expect(categories(cat, needsFuture)).toEqual(['ready', 'affordable', 'future']);
  expect(needsFuture.nextStarter).toBe(nextStarter);

  const filled = refreshBoard(cat, { ...state, wallet: 4, active: [ready.id, future.id] });
  expect(filled.active).toEqual([ready.id, 'dino-start-river', future.id]);
  expect(filled.nextStarter).toBe(nextStarter + 1);
});

it.each([
  ['CC', ['wheels.racing', 'wheels.monster'], ['future', 'future'], ['ready', 'future', 'future']],
  ['BB', ['wheels.mud', 'engine.big'], ['affordable', 'affordable'], ['ready', 'affordable', 'affordable']],
  ['AB', ['wheels.road', 'engine.big'], ['ready', 'affordable'], ['ready', 'affordable', 'future']],
  ['AC', ['wheels.road', 'wheels.monster'], ['ready', 'future'], ['ready', 'affordable', 'future']],
] as const)('fills the vacancy on a %s board and retains both cards', (_label, parts, before, after) => {
  const cat = { ...CATALOGS.race, scenarios: [], starters: [] };
  const p = newProgress(cat, 1, 3);
  for (const part of parts) {
    const variant = cat.variants.find(({ id }) => id === part)!;
    p.challenges[part] = makePracticeChallenge(cat, part, 1, 0, [variant]);
    p.active.push(part);
  }
  expect(categories(cat, p)).toEqual(before);
  const filled = refreshBoard(cat, p);
  expect(categories(cat, filled)).toEqual(after);
  expect(filled.active).toEqual(expect.arrayContaining([...parts]));
  expect(filled.active.filter((id) => !p.active.includes(id))).toHaveLength(1);
});

it('keeps all three cards when reading the board after a purchase changes its mix', () => {
  const cat = CATALOGS.race;
  const fresh = refreshBoard(cat, newProgress(cat, 1, 3));
  const bought = purchase(cat, fresh, 'wheels', 'wheels.mud');
  expect(bought.status).toBe('bought');
  expect(refreshBoard(cat, bought.progress)).toEqual(bought.progress);
});

it('uses the complete build cost to decide whether a FUTURE card is possible', () => {
  const cat = { ...CATALOGS.race, scenarios: [], starters: [] };
  const fresh = newProgress(cat, 1, 3);
  const largestRoute = Math.max(...[...affordability(cat, fresh).routes.values()].map(({ cost }) => cost));
  const dealt = refreshBoard(cat, { ...fresh, wallet: largestRoute });
  expect(categories(cat, dealt)).toEqual(['ready', 'affordable', 'future']);
  expect(dealt.challenges[dealt.active[0]].boardColor).toBe(0);
  const future = dealt.challenges[dealt.active[2]];
  expect(flatChecks(future).length).toBeGreaterThan(1);
  expect(future.stages[0].scenario).toBe('practice');

  const everyRoute = [...affordability(cat, fresh).routes.values()].reduce((sum, { cost }) => sum + cost, 0);
  const rich = refreshBoard(cat, { ...fresh, wallet: everyRoute });
  expect(categories(cat, rich)).toEqual(['ready', 'affordable', 'affordable']);
  expect(new Set(rich.active.map((id) => challengeKey(rich.challenges[id]))).size).toBe(3);
});

it.each(Object.values(CATALOGS).flatMap(cat => READING_LEVELS.map(level => [cat.id, level] as const)))(
  '%s level %i maintains the board over 80 shopper wins per seed', (id, level) => {
    for (const seed of [1, 7, 29]) shopper(CATALOGS[id], level, seed, 80);
  }, 90_000,
);

it('repeats owned practice after all single-part and two-part practice keys were used', () => {
  const cat = { ...CATALOGS.race, scenarios: [], starters: [] };
  let p = newProgress(cat, 1, 3);
  p.overrides = Object.fromEntries(cat.variants.map(({ id }) => [id, 'locked']));
  const owned = cat.aspects.map(({ starters: [id] }) => cat.variants.find((part) => part.id === id)!);
  const builds = owned.flatMap((part, i) => [[part], ...owned.slice(i + 1).map((other) => [part, other])]);
  for (const [i, parts] of builds.entries()) {
    const id = 'used-' + i;
    p.challenges[id] = makePracticeChallenge(cat, id, i, 0, parts);
    p.completed[id] = { build: p.model, wonAt: i, payout: 1 };
  }
  p.lastWin = p.model;
  const before = p;
  p = refreshBoard(cat, p);
  expect(categories(cat, p)).toEqual(['ready', 'ready', 'ready']);
  expect(p.active.every((id) => evaluate(cat, p.model, p.challenges[id]).passed)).toBe(true);
  expect(refreshBoard(cat, p)).toEqual(p);

  // All old checks are still used, including the only single-part swap.
  const alternative = cat.variants.find(({ id }) => id === 'wheels.mud')!;
  const challenge = makePracticeChallenge(cat, 'used-swap', 1, 0, [alternative]);
  const withSwap = refreshBoard(cat, {
    ...before, overrides: { ...before.overrides, [alternative.id]: 'open' },
    challenges: { ...before.challenges, [challenge.id]: challenge },
    completed: { ...before.completed, [challenge.id]: { build: { ...before.model, wheels: alternative.id }, wonAt: 1, payout: 1 } },
  });
  expect(withSwap.active.every((id) => !evaluate(cat, withSwap.model, withSwap.challenges[id]).passed)).toBe(true);
});

it('preserves every card on a full legacy board without READY through reads and purchases', () => {
  const cat = CATALOGS.dino;
  const p = newProgress(cat, 1, 3);
  const budget = affordability(cat, p);
  const parts = [...budget.routes].sort((a, b) => b[1].cost - a[1].cost)
    .slice(0, 3).map(([id]) => cat.variants.find((part) => part.id === id)!);
  const cards = parts.map((part, i) => makePracticeChallenge(cat, `old-${i}`, i, 0, [part]));
  p.active = cards.map(({ id }) => id);
  p.challenges = Object.fromEntries(cards.map((card) => [card.id, card]));
  const loaded = refreshBoard(cat, p);
  expect(categories(cat, loaded)).toEqual(['future', 'future', 'future']);
  expect(loaded.active).toEqual(p.active);
  const bought = purchase(cat, loaded, 'tail', 'tail.long');
  expect(bought.status).toBe('bought');
  expect(categories(cat, bought.progress)).toEqual(['future', 'future', 'future']);
  expect(bought.progress.active).toEqual(loaded.active);
  expect(bought.progress.challenges).toEqual(loaded.challenges);
});
