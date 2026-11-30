import { expect, it } from 'vitest';
import { CATALOGS } from '../content';
import { RACE_PLAIN_DEFAULTS } from '../content/plainDefaults';
import type { WorkshopCatalog } from '../core/types';
import { newProgress, purchase, recordWin, setPart } from './board';
import { index } from './catalogIndex';
import { evaluate } from './evaluate';
import { makePracticeChallenge } from './practice';
import { priceOf, shopOffers } from './shop';
import { flatChecks } from './util';
import { solve } from './solver';
import { newPlayerSave, normalizeSave } from './save';
import { available } from './available';
import { partTag } from './stats';

function openingState(cat: WorkshopCatalog, unlockedAspects: number) {
  const progress = { ...newProgress(cat, 1, 1), firstWins: 9, unlockedAspects, wallet: 24 };
  const make = (id: string, variant: string) => makePracticeChallenge(cat, id, 1, 0, [index(cat).variantById.get(variant)!]);
  const won = make('won', progress.model[cat.aspects[0].id]);
  const other = make('other', cat.aspects[1].starters[0]);
  const future = make('future', cat.aspects[2].starters[0]);
  const cards = [won, other, future].map((card, boardColor) => ({ ...card, boardColor }));
  progress.active = cards.map(card => card.id);
  progress.challenges = Object.fromEntries(cards.map(card => [card.id, card]));
  return { progress, won: cards[0] };
}

it('opens a station with a real challenge that requires its free offer, then purchases it for zero', () => {
  const base = CATALOGS.race;
  const cat: WorkshopCatalog = {
    ...base,
    scenarios: base.scenarios.map(scenario => scenario.id !== 'turn' ? scenario : ({
      ...scenario,
      facets: scenario.facets.map(facet => facet.id !== 'turn.handling' ? facet : ({
        ...facet,
        check: () => [{ kind: 'tag' as const, tag: partTag('springs.sport') }],
      })),
    })),
  };
  const { progress, won } = openingState(cat, 4); // Springs are the fifth station.
  const result = recordWin(cat, progress, won.id, progress.model, 10);
  expect(result.openedStation).toMatchObject({ aspect: 'springs', freePart: 'springs.sport' });
  const { freePart } = result.openedStation!;
  const next = result.progress;
  expect(next.freeParts.springs).toBe(freePart);
  expect(priceOf(cat, freePart, next)).toBe(0);
  const [otherOffer] = shopOffers(cat, next, 'springs').filter(offer => offer.variant !== freePart);
  expect(otherOffer).toBeDefined();
  expect(otherOffer!.price).toBe(priceOf(cat, otherOffer!.variant, { ...next, freeParts: {} }));

  const welcome = next.challenges[result.newChallenges[0]];
  expect(welcome).toBeDefined();
  expect(welcome.stages[0].scenario).not.toBe('practice');
  expect(welcome.boardColor).toBe(won.boardColor);
  const checks = flatChecks(welcome);
  expect(solve(cat, checks, new Set([...available(cat, next), freePart]))).not.toBeNull();
  expect(solve(cat, checks, new Set([...available(cat, next)].filter(id => id !== freePart)))).toBeNull();
  expect(evaluate(cat, next.model, welcome).passed).toBe(false);
  const save = JSON.parse(JSON.stringify({ ...newPlayerSave(1), workshops: { race: next } }));
  const restored = normalizeSave(CATALOGS, save)!;
  expect(restored.workshops.race?.freeParts).toEqual({ springs: freePart });

  const bought = purchase(cat, next, 'springs', freePart);
  expect(bought).toMatchObject({ status: 'bought', price: 0 });
  expect(bought.progress.wallet).toBe(next.wallet);
  expect(bought.progress.freeParts.springs).toBeUndefined();
  expect(evaluate(cat, bought.progress.model, welcome).passed).toBe(false);
  const solution = solve(cat, checks, new Set([...available(cat, bought.progress), freePart]));
  expect(solution).not.toBeNull();
  let equipped = bought.progress;
  for (const [aspect, part] of Object.entries(solution!.build)) equipped = setPart(cat, equipped, aspect, part);
  expect(evaluate(cat, equipped.model, welcome).passed).toBe(true);
  expect(recordWin(cat, equipped, welcome.id, equipped.model, 11).firstWin).toBe(true);
});

it('falls back to a practice card for the free part when no real welcome challenge can be made', () => {
  const cat: WorkshopCatalog = { ...CATALOGS.race, scenarios: [], starters: [] };
  const { progress, won } = openingState(cat, 4);
  const result = recordWin(cat, progress, won.id, progress.model, 10);
  expect(result.openedStation?.aspect).toBe('springs');
  const welcome = result.progress.challenges[result.newChallenges[0]];
  expect(welcome.stages[0].scenario).toBe('practice');
  const targets = flatChecks(welcome).flatMap(check => check.kind === 'tag' && check.tag.startsWith('variant:')
    ? [check.tag.slice('variant:'.length)] : []);
  expect(targets).toEqual([result.openedStation!.freePart]);
  expect(targets.every(id => !RACE_PLAIN_DEFAULTS.includes(id))).toBe(true);
  expect(evaluate(cat, result.progress.model, welcome).passed).toBe(false);
  expect(evaluate(cat, { ...result.progress.model, springs: result.openedStation!.freePart }, welcome).passed).toBe(true);
  expect(result.progress.freeParts.springs).toBe(result.openedStation!.freePart);
});
