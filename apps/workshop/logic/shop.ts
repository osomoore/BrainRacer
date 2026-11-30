/** Shop offers, prices and purchases. Pure workshop progression rules. */
import { WS_RULES, WS_PRICES } from '../config';
import type { ShopOffer } from '../core/engineApi';
import type { AspectId, VariantId, WorkshopCatalog, WorkshopProgress } from '../core/types';
import { visibleAspectIds } from './aspects';
import { index } from './catalogIndex';

type ShopProgress = Pick<WorkshopProgress, 'wallet' | 'bought' | 'overrides' | 'unlockedAspects' | 'startingAspects'>
  & Partial<Pick<WorkshopProgress, 'freeParts'>>;

function aspectOrder(cat: WorkshopCatalog, aspect: AspectId): VariantId[] {
  const a = cat.aspects.find((item) => item.id === aspect);
  if (!a) return [];
  const variants = index(cat).variantById;
  return [a.starters[1], ...cat.unlockOrder.filter((id) => variants.get(id)?.aspect === aspect)];
}

/** Price of a variant in its original offer order. The first starter is free. */
export function priceOf(cat: WorkshopCatalog, variant: VariantId, progress?: Pick<WorkshopProgress, 'startingAspects'> & Partial<Pick<WorkshopProgress, 'freeParts'>>): number {
  const aspect = index(cat).variantById.get(variant)?.aspect;
  if (!aspect) return 0;
  if (progress?.freeParts?.[aspect] === variant) return 0;
  const i = aspectOrder(cat, aspect).indexOf(variant);
  if (i < 0) return 0;
  const starting = progress?.startingAspects.includes(aspect) ?? true;
  if (starting) return WS_PRICES.starting[i] ?? WS_PRICES.step * i;
  return WS_PRICES.laterFirst + WS_PRICES.step * i;
}

function unownedOrder(cat: WorkshopCatalog, p: ShopProgress, aspect: AspectId): VariantId[] {
  return aspectOrder(cat, aspect).filter((id) => !p.bought.includes(id) && p.overrides[id] !== 'open' && p.overrides[id] !== 'locked');
}

/** Cheapest purchases that reveal and buy each unowned variant, including later offers. */
export function purchaseRoutes(cat: WorkshopCatalog, p: ShopProgress) {
  const routes = new Map<VariantId, { variants: VariantId[]; cost: number }>();
  for (const id of visibleAspectIds(cat, p)) {
    const ordered = unownedOrder(cat, p, id);
    const prices = ordered.map((variant) => priceOf(cat, variant, p));
    ordered.forEach((variant, i) => {
      const count = Math.max(0, i - WS_RULES.offersPerAspect + 1);
      const reveal = ordered.slice(0, i).map((part, index) => ({ part, index, price: prices[index] }))
        .sort((a, b) => a.price - b.price || a.index - b.index).slice(0, count)
        .sort((a, b) => a.index - b.index);
      routes.set(variant, { variants: [...reveal.map(({ part }) => part), variant], cost: reveal.reduce((sum, item) => sum + item.price, prices[i]) });
    });
  }
  return routes;
}

/** Up to the next two ordinary variants at a station; admin-open parts are omitted. */
export function shopOffers(cat: WorkshopCatalog, p: ShopProgress, aspect: AspectId): ShopOffer[] {
  if (!visibleAspectIds(cat, p).includes(aspect)) return [];
  const ordered = unownedOrder(cat, p, aspect);
  return ordered.slice(0, WS_RULES.offersPerAspect).map((variant) => {
    const price = priceOf(cat, variant, p);
    return { variant, price, affordable: p.wallet >= price };
  });
}
