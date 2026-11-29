/** Aspects in play. At level 1 only WS_STARTER_ASPECTS[workshop] are shown and used; the others stay pinned to their first starter. */
import { WS_STARTER_ASPECTS } from '../config';
import type { AspectDef, AspectId, ReadingLevel, VariantId, WorkshopCatalog, WorkshopId, WorkshopProgress } from '../core/types';
import { index } from './catalogIndex';

type Leveled = Pick<WorkshopProgress, 'starterOnly'>;

/** Aspect ids in catalog order, trimmed to six at level 1. */
export function aspectIdsAt(cat: Pick<WorkshopCatalog, 'id' | 'aspects'>, starterOnly: boolean | undefined): AspectId[] {
  const all = cat.aspects.map((a) => a.id);
  if (!starterOnly) return all;
  const keep = new Set<string>(WS_STARTER_ASPECTS[cat.id] ?? []);
  const shown = all.filter((id) => keep.has(id));
  return shown.length ? shown : all;
}

/** Aspect ids used by this board. */
export function visibleAspectIds(cat: Pick<WorkshopCatalog, 'id' | 'aspects'>, p: Leveled): AspectId[] {
  return aspectIdsAt(cat, p.starterOnly);
}

export function visibleAspects(cat: WorkshopCatalog, p: Leveled): AspectDef[] {
  const ids = new Set(visibleAspectIds(cat, p));
  return cat.aspects.filter((a) => ids.has(a.id));
}

/** True when `aspect` is trimmed away for this progress. Needs only the workshop id, so it also works from a saved challenge. */
export function isHiddenAspect(workshop: WorkshopId, p: Leveled, aspect: AspectId): boolean {
  if (!p.starterOnly) return false;
  const keep = WS_STARTER_ASPECTS[workshop];
  return !!keep?.length && !keep.includes(aspect);
}

/** True when every part belongs to a visible aspect (an empty list is fine). */
export function partsVisible(cat: WorkshopCatalog, p: Leveled, parts: readonly VariantId[]): boolean {
  const ix = index(cat);
  const visible = new Set(visibleAspectIds(cat, p));
  return parts.every((id) => {
    const aspect = ix.variantById.get(id)?.aspect;
    return aspect !== undefined && visible.has(aspect);
  });
}

/** The progress flag that goes with a reading level. */
export const starterAspectFlag = (reading: ReadingLevel | undefined): { starterOnly?: true } => reading === 1 ? { starterOnly: true } : {};
