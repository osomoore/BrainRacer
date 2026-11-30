import { describe, expect, it } from 'vitest';
import { CATALOGS } from '../content';
import { starterWordProblems } from '../content/starterWords';
import { stationOfferPriceLabel, stationWelcomeFree, stationWelcomeLine, stationWelcomeNames } from './stationWelcome';
import { queueWinAnnouncements } from './stationWelcome';

describe('station welcome UI copy', () => {
  it('uses decodable Level 1 station and part names from both catalogs', () => {
    for (const cat of Object.values(CATALOGS)) {
      for (const aspect of cat.aspects) {
        const eligible = [aspect.starters[1], ...cat.unlockOrder.filter((id) => cat.variants.find((variant) => variant.id === id)?.aspect === aspect.id)];
        for (const id of eligible) {
          const names = stationWelcomeNames(cat, aspect.id, id);
          expect(starterWordProblems(cat, stationWelcomeLine(1, names.aspect, names.part))).toEqual([]);
        }
      }
    }
  });

  it('uses the specified level two and three wording', () => {
    expect(stationWelcomeLine(1, 'Wheels', 'Mud Tires')).toBe('Look! Wheels is open. Get Mud Tires for free!');
    expect(stationWelcomeLine(2, 'Wheels', 'Mud Tires')).toBe('The Wheels station is open! Your first Mud Tires is free.');
    expect(stationWelcomeLine(3, 'Wheels', 'Mud Tires')).toBe('The Wheels station just opened, and Mud Tires is free to try.');
  });

  it('queues an opened station only when recordWin reports one, after any buddy', () => {
    const queued: unknown[] = [];
    const ctx = {
      queueBuddyUnlock: (ws: string, buddy: string) => queued.push(['buddy', ws, buddy]),
      queueStationWelcome: (ws: string, welcome: unknown) => queued.push(['station', ws, welcome]),
    };
    queueWinAnnouncements(ctx, 'race', { unlockedBuddy: 'puffCub', openedStation: undefined });
    expect(queued).toEqual([['buddy', 'race', 'puffCub']]);
    queueWinAnnouncements(ctx, 'dino', { unlockedBuddy: 'puffCub', openedStation: { aspect: 'wheels', freePart: 'wheels.mud' } });
    expect(queued.slice(1)).toEqual([
      ['buddy', 'dino', 'puffCub'],
      ['station', 'dino', { aspect: 'wheels', freePart: 'wheels.mud' }],
    ]);
  });

  it('renders the free offer label only for the free part', () => {
    const freePart = { variant: 'wheels.mud', price: 0 };
    const paidPart = { variant: 'wheels.snow', price: 8 };
    expect(stationWelcomeFree(freePart, 'wheels.mud')).toBe(true);
    expect(stationWelcomeFree(paidPart, 'wheels.mud')).toBe(false);
    expect(stationWelcomeFree(freePart, undefined)).toBe(false);
    expect(stationOfferPriceLabel(freePart, 'wheels.mud')).toBe('Free');
    expect(stationOfferPriceLabel(paidPart, 'wheels.mud')).toBe('8');
    expect(stationOfferPriceLabel(freePart)).toBe('0');
  });
});
