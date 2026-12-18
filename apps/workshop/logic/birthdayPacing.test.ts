/**
 * Birthday PACING: when does a New Reader first get offered a birthday, and does the supply of stories keep up?
 *
 * A birthday is only ever assigned once the player OWNS a loadout clearing every stage of a story, so these
 * numbers are the real gate on the feature - not challenge difficulty, and not the wallet. Two things drive them:
 * which stations are open (`WS_ASPECT_ORDER`, one more per `WS_BUDDIES.winsPerUnlock` wins) and what the parts
 * cost (`priceOf` charges the cheap `WS_PRICES.starting` tier ONLY for aspects in `startingAspects`, so for a
 * New Reader every station past the first four is permanently on the dearer `laterFirst` tier).
 *
 * The curve pinned here was chosen by measuring all 720 orderings of the six non-starting stations. With Lantern
 * and Song late (the original order) NO story was reachable before ~20 wins and only three before ~40, which left
 * a slow player sitting in a dead zone for days. Any change to the station order, to part prices, or to a story's
 * thresholds will move these numbers - that is the point of the test, so re-measure rather than just re-baseline.
 */
import { describe, expect, it } from 'vitest';
import { WS_BUDDIES, WS_START_ASPECTS } from '../config';
import { FAERY_CATALOG as cat } from '../content/faery/catalog';
import { aspectIdsAt } from './aspects';
import { BIRTHDAY_STORIES, storyChecks } from './birthday';
import { newProgress } from './board';
import { priceOf } from './shop';
import { solve } from './solver';

/** A level-1 profile: the first four stations are its `startingAspects`, everything later is dearer. */
const newReader = newProgress(cat, undefined, 1);
const prices = new Map(cat.variants.map((v) => [v.id, priceOf(cat, v.id, newReader)]));
const firstStarters = new Set(cat.aspects.map((a) => a.starters[0]));

/** Every part of an open station, plus the first starter of every station (always owned, even when hidden). */
function ownableAt(stationCount: number): Set<string> {
  const open = new Set(aspectIdsAt(cat, stationCount));
  return new Set(cat.variants.filter((v) => open.has(v.aspect) || firstStarters.has(v.id)).map((v) => v.id));
}

function feasibleAt(stationCount: number) {
  const pool = ownableAt(stationCount);
  return BIRTHDAY_STORIES
    .map((story) => ({ id: story.id, sol: solve(cat, storyChecks(story), pool, { variantCosts: prices }) }))
    .filter((row): row is { id: string; sol: NonNullable<typeof row.sol> } => !!row.sol);
}

/** Wins a New Reader needs for this many open stations. */
const winsFor = (stationCount: number) => (stationCount - WS_START_ASPECTS[1]) * WS_BUDDIES.winsPerUnlock;

describe('birthday pacing for a New Reader', () => {
  it('opens the first four stations and unlocks one per ten wins', () => {
    expect(newReader.startingAspects).toEqual(['clothes', 'wings', 'wand', 'element']);
    expect(winsFor(5)).toBe(10);
    expect(winsFor(7)).toBe(30);
  });

  it('offers exactly one story on the starting four, so a first day can hold a birthday', () => {
    // Reordering stations alone could never do this - at four stations the pool is fixed, so the ONLY lever is a
    // story whose stages clear on starting gear. Cinderella's `coach` stage is tuned to be that story: it needs
    // no Lantern, so it is live from the very first win and gated only by saving up for the parts. Keep at least
    // one story in this list, or a child's first day has no birthday in it at any amount of play.
    const starting = feasibleAt(WS_START_ASPECTS[1]);
    expect(starting.map((r) => r.id)).toEqual(['cinderella']);
    expect(starting[0].sol.cost, 'coins a New Reader must save before their first birthday').toBeLessThanOrEqual(22);
  });

  it('supplies stories faster than one birthday a day can consume them', () => {
    // Only one birthday may be completed per calendar day, so the supply at each step has to stay ahead of the
    // days spent reaching the next step. These are floors, not exact counts: more is always fine.
    expect(feasibleAt(5).length, 'at ~10 wins').toBeGreaterThanOrEqual(2);
    expect(feasibleAt(6).length, 'at ~20 wins').toBeGreaterThanOrEqual(6);
    expect(feasibleAt(7).length, 'at ~30 wins').toBe(BIRTHDAY_STORIES.length);
  });

  it('keeps every story reachable by the seventh station', () => {
    // No story may depend on the last three stations, or it would be unreachable until ~60 wins.
    for (const story of BIRTHDAY_STORIES) {
      expect(solve(cat, storyChecks(story), ownableAt(7), { stopAtFirst: true }), story.id).not.toBeNull();
    }
  });

  it('prices the first reachable story within early earnings', () => {
    // A New Reader has earned roughly 21 coins by their tenth win and 39 by their fifteenth, and must spend on
    // ordinary cards too - so the cheapest story at the first unlock has to sit near the bottom of that range.
    // Cinderella is the one tuned for this (see its `coach` stage); snow-white's price is structural, since
    // `#disenchant` forces a dear wand and its thresholds cannot buy it down.
    const cheapest = feasibleAt(5).sort((a, b) => a.sol.cost - b.sol.cost)[0];
    expect(cheapest.id).toBe('cinderella');
    expect(cheapest.sol.cost).toBeLessThanOrEqual(22);
  });

  it('never offers a story the player cannot build from parts already owned', () => {
    // The severe failure mode: an assignment blocks every later birthday until it is completed, so a story that
    // is assignable but unbuildable locks a child out of the feature permanently.
    for (let n = WS_START_ASPECTS[1]; n <= cat.aspects.length; n++) {
      const pool = ownableAt(n);
      for (const row of feasibleAt(n)) {
        const story = BIRTHDAY_STORIES.find((s) => s.id === row.id)!;
        expect(solve(cat, storyChecks(story), pool, { stopAtFirst: true }), `${row.id} @${n}`).not.toBeNull();
      }
    }
  });
});
