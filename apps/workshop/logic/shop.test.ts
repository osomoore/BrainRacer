import { describe, expect, it } from 'vitest';
import { CATALOGS } from '../content';
import { newProgress, purchase } from './board';
import { FIXTURE_CATALOG as C } from './testing/fixtureCatalog';
import { priceOf, purchaseRoutes, shopOffers } from './shop';

const rich = () => ({ ...newProgress(C), wallet: 100 });

describe('fixed shop prices', () => {
  it('prices each purchasable variant by its place in its aspect shop order: 2, 4, 8', () => {
    expect(priceOf(C, 'wheels.mud')).toBe(2);
    expect(priceOf(C, 'wheels.racing')).toBe(4);
    expect(priceOf(C, 'wheels.snow')).toBe(8);
  });

  it('keeps a free owned starter at 0', () => {
    expect(priceOf(C, 'wheels.road')).toBe(0);
  });

  it('shows the next two unowned variants with their fixed prices', () => {
    const p = rich();
    const offers = shopOffers(C, p, 'wheels');
    expect(offers.map((o) => [o.variant, o.price])).toEqual([['wheels.mud', 2], ['wheels.racing', 4]]);
  });

  it('includes the cheapest prerequisite purchases in a hidden variant’s route', () => {
    const p = newProgress(C);
    expect(purchaseRoutes(C, p).get('wheels.snow')).toEqual({
      variants: ['wheels.mud', 'wheels.snow'], cost: 10,
    });
    const bought = purchase(C, p, 'wheels', 'wheels.mud').progress;
    expect(purchaseRoutes(C, bought).get('wheels.snow')).toEqual({
      variants: ['wheels.snow'], cost: 8,
    });
  });

  it('uses the free second offer as the cheapest prerequisite to reveal the third variant', () => {
    const p = { ...newProgress(C), freeParts: { wheels: 'wheels.racing' } };
    expect(shopOffers(C, p, 'wheels').map(({ variant, price }) => [variant, price]))
      .toEqual([['wheels.mud', 2], ['wheels.racing', 0]]);
    expect(purchaseRoutes(C, p).get('wheels.snow')).toEqual({
      variants: ['wheels.racing', 'wheels.snow'], cost: 8,
    });
  });

  it('skips bought variants without re-pricing the rest', () => {
    const before = Object.fromEntries(C.variants.map((v) => [v.id, priceOf(C, v.id)]));
    let p = rich();
    p = purchase(C, p, 'wheels', 'wheels.mud').progress;
    const offers = shopOffers(C, p, 'wheels');
    expect(offers.map((o) => [o.variant, o.price])).toEqual([['wheels.racing', 4], ['wheels.snow', 8]]);
    for (const v of C.variants) expect(priceOf(C, v.id)).toBe(before[v.id]);
  });

  it('never changes any price when a purchase is made in any aspect', () => {
    const before = Object.fromEntries(C.variants.map((v) => [v.id, priceOf(C, v.id)]));
    let p = rich();
    for (const offer of shopOffers(C, p, 'paint')) {
      p = purchase(C, p, 'paint', offer.variant).progress;
      for (const v of C.variants) expect(priceOf(C, v.id)).toBe(before[v.id]);
    }
    for (const o of shopOffers(C, p, 'paint')) expect(o.price).toBe(before[o.variant]);
  });

  it('marks offers affordable from the wallet balance', () => {
    const p = { ...newProgress(C), wallet: 2 };
    const offers = shopOffers(C, p, 'wheels');
    expect(offers.find((o) => o.variant === 'wheels.mud')).toMatchObject({ price: 2, affordable: true });
    expect(offers.find((o) => o.variant === 'wheels.racing')).toMatchObject({ price: 4, affordable: false });
  });
});

it.each([
  ['race', 'springs'], ['dino', 'claws'],
] as const)('charges the later curve for every paid variant when %s %s was earned', (id, aspect) => {
  const cat = CATALOGS[id];
  const starting = newProgress(cat, undefined, 2);
  const earned = { ...newProgress(cat, undefined, 1), unlockedAspects: 5 };
  const { starters } = cat.aspects.find(a => a.id === aspect)!;
  const order = [starters[1], ...cat.unlockOrder.filter(id => cat.variants.find(v => v.id === id)?.aspect === aspect)];
  expect(priceOf(cat, starters[0], earned)).toBe(0);
  expect(shopOffers(cat, earned, aspect)[0]).toMatchObject({ variant: starters[1], price: 8, affordable: false });
  expect(purchase(cat, earned, aspect, starters[1]).status).toBe('unaffordable');
  for (const [i, id] of order.entries()) {
    expect(priceOf(cat, id, starting)).toBe([2, 4, 8, 12, 16][i]);
    expect(priceOf(cat, id, earned)).toBe([8, 12, 16, 20, 24][i]);
  }
  expect(purchase(cat, { ...earned, wallet: 8 }, aspect, starters[1])).toMatchObject({ status: 'bought', progress: { wallet: 0 } });
});
