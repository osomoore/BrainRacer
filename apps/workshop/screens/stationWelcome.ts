import type { ReadingLevel, WorkshopCatalog } from '../core/types';
import type { PaneContext } from '../core/runtime';
import type { StationWelcomeOutcome } from '../logic/board';
import type { WorkshopId } from '../core/types';

export function stationWelcomeLine(reading: ReadingLevel, aspect: string, part: string): string {
  if (reading === 1) return `Look! ${aspect} is open. Get ${part} for free!`;
  if (reading === 2) return `The ${aspect} station is open! Your first ${part} is free.`;
  return `The ${aspect} station just opened, and ${part} is free to try.`;
}

export function stationWelcomeFree(offer: { variant: string; price: number }, freePart?: string): boolean {
  return offer.variant === freePart;
}

export function stationOfferPriceLabel(offer: { variant: string; price: number }, freePart?: string): string {
  return stationWelcomeFree(offer, freePart) ? 'Free' : String(offer.price);
}

export function queueWinAnnouncements(
  ctx: Pick<PaneContext, 'queueBuddyUnlock' | 'queueStationWelcome'>,
  workshop: WorkshopId,
  win: Pick<StationWelcomeOutcome, 'unlockedBuddy' | 'openedStation'>,
): void {
  if (win.unlockedBuddy) ctx.queueBuddyUnlock(workshop, win.unlockedBuddy);
  if (win.openedStation) ctx.queueStationWelcome(workshop, win.openedStation);
}

export function stationWelcomeNames(cat: WorkshopCatalog, aspectId: string, partId: string): { aspect: string; part: string } {
  return {
    aspect: cat.aspects.find((item) => item.id === aspectId)?.label ?? aspectId,
    part: cat.variants.find((item) => item.id === partId)?.name ?? partId,
  };
}

