import { WS_BUDDIES } from '../../config';
import type { AspectId, Model, VariantId, WorkshopCatalog, WorkshopProgress } from '../../core/types';
import { aspectOrder } from '../aspects';
import { available } from '../available';
import { index } from '../catalogIndex';
import { purchaseRoutes } from '../shop';
import { solve } from '../solver';
import { storyChecks, storyPassesStage, type BirthdayStory } from './index';

export interface BirthdayGearPick {
  aspect: AspectId;
  station: string;
  name: string;
  variant: VariantId;
  owned: boolean;
  winsToOpen: number;
  buyFirst?: string;
}

export interface BirthdayGearHelp {
  build: Model;
  picks: BirthdayGearPick[];
  cost: number;
}

/** Find one build for the entire story, using the earliest stations and cheapest shop routes available. */
export function birthdayGearHelp(story: BirthdayStory, cat: WorkshopCatalog, progress: WorkshopProgress): BirthdayGearHelp | null {
  const order = aspectOrder(cat);
  const { variantById } = index(cat);
  const stations = new Map(cat.aspects.map(({ id, label }) => [id, label]));
  const checks = storyChecks(story);
  const winsPerStation = WS_BUDDIES.winsPerUnlock;
  const changeWeight = order.length + 1;
  for (let count = progress.unlockedAspects; count <= order.length; count++) {
    const trial = { ...progress, unlockedAspects: count };
    const owned = available(cat, trial);
    const routes = purchaseRoutes(cat, trial);
    const pool = new Set([...owned, ...routes.keys()]);
    const costs = new Map([...pool].map((id) => {
      const part = variantById.get(id)!;
      return [id, (routes.get(id)?.cost ?? 0) * changeWeight + Number(progress.model[part.aspect] !== id)];
    }));
    const solution = solve(cat, checks, pool, { variantCosts: costs });
    if (!solution) continue;

    const picks: BirthdayGearPick[] = [];
    let cost = 0;
    for (const [i, aspect] of order.entries()) {
      const variant = solution.build[aspect];
      if (variant === progress.model[aspect]) continue;
      const route = routes.get(variant);
      const winsToOpen = Math.max(0, (i + 1 - progress.unlockedAspects) * winsPerStation - progress.firstWins % winsPerStation);
      picks.push({
        aspect, variant, station: stations.get(aspect)!, name: variantById.get(variant)!.name,
        owned: owned.has(variant) && winsToOpen === 0, winsToOpen,
        buyFirst: route && route.variants.length > 1 ? variantById.get(route.variants[0])?.name : undefined,
      });
      cost += route?.cost ?? 0;
    }
    return { build: solution.build, picks, cost };
  }
  return null;
}

/** Use only the changes from the whole-story plan that help the goal the player just missed. */
export function birthdayRetryPicks(story: BirthdayStory, stage: string, cat: WorkshopCatalog, model: Model,
  plan: BirthdayGearHelp): BirthdayGearPick[] {
  const trial = { ...plan.build };
  for (const pick of plan.picks) {
    trial[pick.aspect] = model[pick.aspect];
    if (!storyPassesStage(story, stage, trial, cat)) trial[pick.aspect] = pick.variant;
  }
  return plan.picks.filter(({ aspect }) => trial[aspect] !== model[aspect]);
}

export function birthdayGearDirection(pick: BirthdayGearPick): string {
  if (pick.winsToOpen > 0) {
    const wins = pick.winsToOpen;
    return `Win ${wins} more ${wins === 1 ? 'test' : 'tests'} to open ${pick.station}.`;
  }
  if (pick.buyFirst) return `At ${pick.station}, get ${pick.buyFirst} first.`;
  return `${pick.owned ? 'Pick' : 'Get'} ${pick.name} at ${pick.station}.`;
}
