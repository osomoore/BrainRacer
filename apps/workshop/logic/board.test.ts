import { expect, it } from 'vitest';
import { CATALOGS } from '../content';
import { READING_LEVELS, type ReadingLevel, type WorkshopCatalog, type WorkshopProgress } from '../core/types';
import { affordability, boardCategory } from './affordability';
import { newProgress, purchase, recordWin, refreshBoard } from './board';
import { evaluate } from './evaluate';
import { challengeKey } from './generator';
import { makePracticeChallenge } from './practice';
import { shopOffers } from './shop';
import { solve } from './solver';
import { currencyStarters } from './starters';
import { flatChecks } from './util';

function assertBoard(cat: WorkshopCatalog, p: WorkshopProgress, phase: string, refill: boolean) {
  const budget = affordability(cat, p);
  const context = `${cat.id} win ${p.firstWins} ${phase}, wallet ${p.wallet}`;
  expect(new Set(p.active).size, context).toBe(3);
  const cards = p.active.map((id) => {
    const checks = flatChecks(p.challenges[id]);
    const cost = budget.cheapest(checks)?.cost;
    expect(cost, `${context}, ${id}`).toBeDefined();
    return { id, category: boardCategory(cost!, p.wallet), ready: solve(cat, checks, budget.owned, { ref: p.model }) };
  });
  const ready = cards.filter((card) => card.ready);
  expect(ready.length, context).toBeGreaterThanOrEqual(1);
  expect(ready.map(({ id }) => id), context).toEqual(cards.filter((c) => c.category === 'ready').map(({ id }) => id));

  if (refill) {
    const maximumByAspect = new Map<string, number>();
    for (const part of cat.variants) {
      const cost = budget.routes.get(part.id)?.cost ?? 0;
      maximumByAspect.set(part.aspect, Math.max(maximumByAspect.get(part.aspect) ?? 0, cost));
    }
    const maximum = [...maximumByAspect.values()].reduce((sum, cost) => sum + cost, 0);
    const affordable = [...budget.routes.values()].some(({ cost }) => cost > 0 && cost <= p.wallet);
    const categories = new Set(cards.map((c) => c.category));
    expect(categories.has('affordable'), context).toBe(affordable);
    expect(categories.has('future'), context).toBe(maximum > p.wallet);
    if (affordable || maximum > p.wallet) expect(ready.length, context).toBe(1);
  }
  return ready[0];
}

function shopper(cat: WorkshopCatalog, level: ReadingLevel, seed: number, wins: number) {
  let p = refreshBoard(cat, { ...newProgress(cat, seed, level), genSeq: seed });
  let next = assertBoard(cat, p, `${level} seed ${seed} initial`, true);
  for (let i = 1; i <= wins; i++) {
    const outcome = recordWin(cat, p, next.id, next.ready!.build, i);
    expect(outcome.firstWin, `${level} seed ${seed} win ${i}`).toBe(true);
    p = outcome.progress;
    next = assertBoard(cat, p, `${level} seed ${seed} after win`, true);
    const cheapest = cat.aspects.flatMap(({ id: aspect }) => shopOffers(cat, p, aspect).map((offer) => ({ ...offer, aspect })))
      .filter(({ affordable }) => affordable).sort((a, b) => a.price - b.price)[0];
    if (!cheapest) continue;
    const bought = purchase(cat, p, cheapest.aspect, cheapest.variant);
    expect(bought.status).toBe('bought');
    // Purchases can change the mix, but keep every card and every owned solution.
    expect(new Set(bought.progress.active)).toEqual(new Set(p.active));
    expect(evaluate(cat, next.ready!.build, bought.progress.challenges[next.id]).passed).toBe(true);
    p = bought.progress;
    next = assertBoard(cat, p, `${level} seed ${seed} after purchase`, false);
  }
}

it('keeps a READY card through win 9 and the next purchase in the Dino hard seed-1 shopper run', () => {
  shopper(CATALOGS.dino, 'hard', 1, 9);
});

it('deals READY before a featured starter that becomes affordable from the ninth payout', () => {
  const cat = CATALOGS.dino;
  const p = newProgress(cat, 1, 'hard');
  const byId = (id: string) => cat.variants.find((part) => part.id === id)!;
  const starters = currencyStarters(cat, p.easy);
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
  expect(won.progress.active).toContain('dino-start-river');
  assertBoard(cat, won.progress, 'featured starter', true);
});

it('keeps all three cards when reading the board after a purchase changes its mix', () => {
  const cat = CATALOGS.race;
  const fresh = refreshBoard(cat, newProgress(cat, 1, 'hard'));
  const bought = purchase(cat, fresh, 'wheels', 'wheels.mud');
  expect(bought.status).toBe('bought');
  expect(refreshBoard(cat, bought.progress)).toEqual(bought.progress);
});

it('uses the complete build cost to decide whether a FUTURE card is possible', () => {
  const cat = { ...CATALOGS.race, scenarios: [], starters: [] };
  const fresh = newProgress(cat, 1, 'hard');
  const largestRoute = Math.max(...[...affordability(cat, fresh).routes.values()].map(({ cost }) => cost));
  const dealt = refreshBoard(cat, { ...fresh, wallet: largestRoute });
  assertBoard(cat, dealt, 'bundle over budget', true);
  const future = dealt.challenges[dealt.active[2]];
  expect(flatChecks(future).length).toBeGreaterThan(1);
  expect(future.stages[0].scenario).toBe('practice');

  const everyRoute = [...affordability(cat, fresh).routes.values()].reduce((sum, { cost }) => sum + cost, 0);
  const rich = refreshBoard(cat, { ...fresh, wallet: everyRoute });
  assertBoard(cat, rich, 'every build within budget', true);
  expect(new Set(rich.active.map((id) => challengeKey(rich.challenges[id]))).size).toBe(3);
});

it.each(Object.values(CATALOGS))('maintains the board over 60 shopper wins per seed and level in $id', (cat) => {
  for (const level of READING_LEVELS) {
    for (const seed of [1, 2, 3, 7, 11, 29]) shopper(cat, level, seed, 60);
  }
}, 55_000);

it('repeats owned practice after all single-part and two-part practice keys were used', () => {
  const cat = { ...CATALOGS.race, scenarios: [], starters: [] };
  let p = newProgress(cat, 1, 'hard');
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
  assertBoard(cat, p, 'fully locked', true);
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

it('replaces only the costliest card if a purchase finds a legacy board without READY', () => {
  const cat = CATALOGS.dino;
  const p = newProgress(cat, 1, 'hard');
  const budget = affordability(cat, p);
  const parts = [...budget.routes].sort((a, b) => b[1].cost - a[1].cost)
    .slice(0, 3).map(([id]) => cat.variants.find((part) => part.id === id)!);
  const cards = parts.map((part, i) => makePracticeChallenge(cat, `old-${i}`, i, 0, [part]));
  p.active = cards.map(({ id }) => id);
  p.challenges = Object.fromEntries(cards.map((card) => [card.id, card]));
  const bought = purchase(cat, p, 'tail', 'tail.long');
  const after = affordability(cat, bought.progress);
  const costs = cards.map((card) => after.cheapest(flatChecks(card))!.cost);
  const costliest = costs.indexOf(Math.max(...costs));
  expect(bought.status).toBe('bought');
  const ready = assertBoard(cat, bought.progress, 'legacy purchase', false);
  expect(bought.progress.active.filter((id) => id !== ready.id)).toEqual(cards.filter((_, i) => i !== costliest).map(({ id }) => id));
  expect(challengeKey(bought.progress.challenges[ready.id])).not.toBe(challengeKey(cards[costliest]));
  expect(evaluate(cat, p.model, bought.progress.challenges[ready.id]).passed).toBe(false);
});
