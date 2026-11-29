import type { Challenge, StarterSpec, WorkshopCatalog } from '../core/types';
import { resolveSpec } from './text';
import { hashSeed } from './util';

export function starterChallenge(cat: WorkshopCatalog, spec: StarterSpec): Challenge {
  return resolveSpec(cat, spec, { id: spec.id, source: 'starter', tier: 0, seed: hashSeed(`${cat.id}:${spec.id}`) });
}

interface CurrencyStarter {
  challenge: Challenge;
  shopPart?: StarterSpec['shopPart'];
}

const starterCache = new WeakMap<WorkshopCatalog, CurrencyStarter[]>();

/** Keep authored indexes stable when new stations become visible. */
export function currencyStarters(cat: WorkshopCatalog): readonly CurrencyStarter[] {
  let starters = starterCache.get(cat);
  if (!starters) {
    starters = cat.starters.map(spec => ({ challenge: starterChallenge(cat, spec), shopPart: spec.shopPart }));
    starterCache.set(cat, starters);
  }
  return starters;
}
