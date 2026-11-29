/** Aspect visibility and first-unlock pricing. Hidden stations keep their default part installed. */
import { WS_ASPECT_ORDER, WS_BUDDIES, WS_START_ASPECTS } from '../config';
import type { AspectDef, AspectId, ReadingLevel, VariantId, WorkshopCatalog, WorkshopProgress } from '../core/types';
import { index } from './catalogIndex';

export type AspectProgress = Pick<WorkshopProgress, 'unlockedAspects' | 'startingAspects' | 'pendingAspects'>;

export function aspectOrder(cat: Pick<WorkshopCatalog, 'id' | 'aspects'>): AspectId[] {
  const all = cat.aspects.map(a => a.id);
  const preferred = WS_ASPECT_ORDER[cat.id];
  return [...preferred.filter(id => all.includes(id)), ...all.filter(id => !preferred.includes(id))];
}

export function aspectIdsAt(cat: Pick<WorkshopCatalog, 'id' | 'aspects'>, count: number): AspectId[] {
  return aspectOrder(cat).slice(0, count);
}

export function initialAspects(cat: WorkshopCatalog, reading?: ReadingLevel): AspectProgress {
  const startingAspects = aspectIdsAt(cat, reading === undefined ? cat.aspects.length : WS_START_ASPECTS[reading]);
  return { unlockedAspects: startingAspects.length, startingAspects, pendingAspects: [] };
}

export function raiseAspectMinimum(cat: WorkshopCatalog, p: AspectProgress, reading: ReadingLevel): AspectProgress {
  const minimum = aspectIdsAt(cat, WS_START_ASPECTS[reading]);
  if (minimum.length <= p.unlockedAspects) return p;
  const added = minimum.slice(p.unlockedAspects);
  return {
    unlockedAspects: minimum.length,
    startingAspects: [...p.startingAspects, ...added],
    pendingAspects: [...p.pendingAspects, ...added],
  };
}

export function unlockAspectForWin(cat: WorkshopCatalog, p: WorkshopProgress): void {
  if (p.firstWins % WS_BUDDIES.winsPerUnlock !== 0) return;
  const aspect = aspectOrder(cat)[p.unlockedAspects];
  if (!aspect) return;
  p.unlockedAspects++;
  p.pendingAspects.push(aspect);
}

export function visibleAspectIds(cat: Pick<WorkshopCatalog, 'id' | 'aspects'>, p: Pick<AspectProgress, 'unlockedAspects'>): AspectId[] {
  return aspectIdsAt(cat, p.unlockedAspects);
}

export function visibleAspects(cat: WorkshopCatalog, p: AspectProgress): AspectDef[] {
  const shown = new Set(visibleAspectIds(cat, p));
  return cat.aspects.filter(a => shown.has(a.id));
}

export function isHiddenAspect(cat: WorkshopCatalog, p: Pick<AspectProgress, 'unlockedAspects'>, aspect: AspectId): boolean {
  return cat.aspects.some(a => a.id === aspect) && !visibleAspectIds(cat, p).includes(aspect);
}

export function partsVisible(cat: WorkshopCatalog, p: Pick<AspectProgress, 'unlockedAspects'>, parts: readonly VariantId[]): boolean {
  const variants = index(cat).variantById;
  const visible = new Set(visibleAspectIds(cat, p));
  return parts.every(id => visible.has(variants.get(id)?.aspect ?? ''));
}
